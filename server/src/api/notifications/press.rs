//! A button pressed on a notification. The client names the row and the
//! button; what the button does is read from the caller's own row, so neither
//! a push payload nor a client decides where a press goes.

use std::sync::{Arc, OnceLock};

use axum::body::Body;
use axum::extract::{FromRequestParts, Path, Request, State};
use axum::http::header::AUTHORIZATION;
use axum::http::request::Parts;
use axum::http::{HeaderValue, Method, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::{Json, Router};
use tower::ServiceExt;

use super::inbox::{counts, Counts};
use crate::api::error::json_error;
use crate::api::extract::AuthUser;
use crate::api::util::query;
use crate::db;
use crate::db::notifications::{HeldRow, Settling};
use crate::model::{ActionKind, ActionSpec, User};
use crate::services::jobs::now_ms;
use crate::services::notify;
use crate::state::SharedState;

/// The `/api` routes a press runs, held once the router that serves them is
/// built.
#[derive(Clone, Default)]
pub struct ButtonRoutes(Arc<OnceLock<Router>>);

impl ButtonRoutes {
    /// Keep `api`, the `/api` routes with their state, for every later press.
    pub fn hold(&self, api: Router) {
        let _ = self.0.set(api);
    }
}

/// Who pressed: the caller, the session they pressed with, and the routes a
/// press runs.
pub struct Presser {
    user: User,
    bearer: Option<HeaderValue>,
    routes: ButtonRoutes,
}

impl FromRequestParts<SharedState> for Presser {
    type Rejection = Response;

    async fn from_request_parts(
        parts: &mut Parts,
        state: &SharedState,
    ) -> Result<Self, Self::Rejection> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
        Ok(Presser {
            user,
            bearer: parts.headers.get(AUTHORIZATION).cloned(),
            routes: parts.extensions.get::<ButtonRoutes>().cloned().unwrap_or_default(),
        })
    }
}

struct Answered {
    row: HeldRow,
    settles: bool,
}

/// `POST /api/notifications/:id/actions/:action` press a button of one of the
/// caller's own rows, named by its id or, as a phone's banner names it, by its
/// verb. An api button runs its route with the caller's own
/// session, and the row settles once that route succeeds; a link button
/// answers its `href`. Either way the row counts as read and answered. 404 is
/// no such row or button, 409 a row already settled or past its expiry, and a
/// route that refuses answers its own refusal.
pub async fn press(
    State(state): State<SharedState>,
    Path((id, action)): Path<(String, String)>,
    presser: Presser,
) -> Result<Response, Response> {
    let row = HeldRow {
        user_id: presser.user.id.clone(),
        id,
    };
    let button = pressable(&state, &row, action).await?;
    let settles = button.kind == ActionKind::Api;
    if settles {
        run(&presser, &button).await?;
    }
    let left = record(&state, Answered { row, settles }).await?;
    notify::publish_counts(&state, &presser.user.id, left.unread, left.unseen);
    let href = (!settles).then_some(button.href);
    Ok(Json(serde_json::json!({ "href": href, "unread": left.unread, "unseen": left.unseen }))
        .into_response())
}

async fn pressable(
    state: &SharedState,
    row: &HeldRow,
    action: String,
) -> Result<ActionSpec, Response> {
    let (uid, id) = (row.user_id.clone(), row.id.clone());
    let stored = query(&state.db, move |pool| {
        let conn = pool.get()?;
        Ok(db::notifications::find_notification(&conn, &uid, &id)?)
    })
    .await?
    .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "no such notification"))?;
    if stored.settled_at(now_ms()) {
        return Err(json_error(StatusCode::CONFLICT, "this notification is settled"));
    }
    let named = |button: &ActionSpec| button.id == action;
    let said = |button: &ActionSpec| button.verb.is_some_and(|verb| verb.as_str() == action);
    let found = stored.actions.iter().position(named);
    found
        .or_else(|| stored.actions.iter().position(said))
        .map(|at| stored.actions[at].clone())
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "no such button"))
}

async fn run(presser: &Presser, button: &ActionSpec) -> Result<(), Response> {
    let (Some(api), Some(inner)) = (presser.routes.0.get(), inner_request(presser, button)) else {
        return Err(json_error(StatusCode::UNPROCESSABLE_ENTITY, "this button has no route"));
    };
    let answer = api
        .clone()
        .oneshot(inner)
        .await
        .unwrap_or_else(|never| match never {});
    if answer.status().is_success() {
        Ok(())
    } else {
        Err(answer)
    }
}

fn inner_request(presser: &Presser, button: &ActionSpec) -> Option<Request> {
    let path = button.href.strip_prefix("/api/")?;
    let method = Method::from_bytes(button.method.as_deref().unwrap_or("POST").as_bytes()).ok()?;
    let inner = Request::builder().method(method).uri(format!("/{path}"));
    let bearer = presser.bearer.iter();
    let inner = bearer.fold(inner, |inner, bearer| inner.header(AUTHORIZATION, bearer));
    inner.body(Body::empty()).ok()
}

async fn record(state: &SharedState, answered: Answered) -> Result<Counts, Response> {
    let at = now_ms();
    let (moved, left) = query(&state.db, move |pool| {
        let Answered { row, settles } = answered;
        let conn = pool.get()?;
        db::notifications::mark_interacted(&conn, &row.user_id, &row.id, at)?;
        let by = Settling { by: Some(&row.user_id), at };
        let moved = settles && db::notifications::settle_row(&conn, &row, by)?;
        db::notifications::mark_read(&pool, &row.user_id, Some(std::slice::from_ref(&row.id)), at)?;
        Ok((moved.then_some(row.clone()), counts(&pool, &row.user_id)?))
    })
    .await?;
    if let Some(row) = moved {
        notify::publish_updated(state, &row);
    }
    Ok(left)
}
