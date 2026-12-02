//! What a person said of a title by hand: not for them, liked or loved (BROWSE-75).

use axum::Json;
use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use serde::Serialize;

use crate::api::util::query;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::db;
use crate::model::Reaction;
use crate::state::SharedState;

#[derive(Debug, Serialize)]
struct Reacted {
    id: String,
    reaction: Reaction,
}

/// `PUT /api/reactions/:id/:reaction` (Bearer) → 204, `reaction` being
/// `not-for-me`, `like` or `love`. It replaces what the caller said of the
/// movie or show before.
pub async fn react(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path((title_id, reaction)): Path<(String, Reaction)>,
) -> Response {
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Subject(&title_id)).await {
        return resp;
    }
    let uid = viewer.user.id.clone();
    let saved = query(&state.db, move |pool| {
        db::react(&pool, &uid, (&title_id, reaction))
    })
    .await;
    moved(&state, &viewer.user.id, saved)
}

/// `DELETE /api/reactions/:id` (Bearer) → 204. Forgets what the caller said of
/// the title. Idempotent.
pub async fn unreact(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(title_id): Path<String>,
) -> Response {
    let uid = viewer.user.id.clone();
    let forgotten = query(&state.db, move |pool| db::unreact(&pool, &uid, &title_id)).await;
    moved(&state, &viewer.user.id, forgotten)
}

/// `GET /api/reactions` (Bearer) → `{ id, reaction }[]`, the latest first,
/// keeping only the titles the caller may still see.
pub async fn list(State(state): State<SharedState>, AuthViewer(viewer): AuthViewer) -> Response {
    let uid = viewer.user.id.clone();
    let said = match query(&state.db, move |pool| db::reactions(&pool, &uid)).await {
        Ok(said) => said,
        Err(resp) => return resp,
    };
    let ids = said.iter().map(|(id, _, _)| id.clone()).collect();
    match visibility::visible_saved_ids(&state, &viewer, ids).await {
        Ok(visible) => Json(
            said.into_iter()
                .filter(|(id, _, _)| visible.contains(id))
                .map(|(id, reaction, _)| Reacted { id, reaction })
                .collect::<Vec<_>>(),
        )
        .into_response(),
        Err(resp) => resp,
    }
}

fn moved(state: &SharedState, user_id: &str, written: Result<(), Response>) -> Response {
    match written {
        Ok(()) => {
            state.home.moved(user_id);
            StatusCode::NO_CONTENT.into_response()
        }
        Err(resp) => resp,
    }
}
