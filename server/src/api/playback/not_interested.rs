//! The titles a person said they are not interested in (BROWSE-52).

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::Json;

use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db;
use crate::state::SharedState;

/// `PUT /api/not-interested/:id` (Bearer) → 204. No recommendation offers the
/// movie or show again, and what it is counts against the caller's taste.
pub async fn mark(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(title_id): Path<String>,
) -> Response {
    match visibility::gate(&state, &viewer, Title::Subject(&title_id)).await {
        Ok(()) => change(&state, (viewer.user.id, title_id), db::mark_not_interested).await,
        Err(resp) => resp,
    }
}

/// `DELETE /api/not-interested/:id` (Bearer) → 204. Takes it back. Idempotent.
pub async fn unmark(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(title_id): Path<String>,
) -> Response {
    change(&state, (viewer.user.id, title_id), db::unmark_not_interested).await
}

/// `GET /api/not-interested` (Bearer) → `string[]`, the latest first, keeping
/// only the titles the caller may still see.
pub async fn list(State(state): State<SharedState>, AuthViewer(viewer): AuthViewer) -> Response {
    let uid = viewer.user.id.clone();
    let ids: Vec<String> = match query(&state.db, move |pool| db::not_interested(&pool, &uid)).await {
        Ok(titles) => titles.into_iter().map(|(id, _)| id).collect(),
        Err(resp) => return resp,
    };
    match visibility::visible_saved_ids(&state, &viewer, ids.clone()).await {
        Ok(visible) => Json(ids.into_iter().filter(|id| visible.contains(id)).collect::<Vec<_>>()).into_response(),
        Err(resp) => resp,
    }
}

async fn change(
    state: &SharedState,
    (user_id, title_id): (String, String),
    write: fn(&db::Pool, &str, &str) -> anyhow::Result<()>,
) -> Response {
    let uid = user_id.clone();
    match query(&state.db, move |pool| write(&pool, &uid, &title_id)).await {
        Ok(()) => {
            state.home.moved(&user_id);
            StatusCode::NO_CONTENT.into_response()
        }
        Err(resp) => resp,
    }
}
