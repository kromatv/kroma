//! The titles a person said they are not interested in (BROWSE-52).

use axum::extract::{Path, State};
use axum::response::Response;

use super::{choose, visible_ids, Answer};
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
        Ok(()) => choose(&state, (viewer.user.id, title_id), db::mark_not_interested).await,
        Err(resp) => resp,
    }
}

/// `DELETE /api/not-interested/:id` (Bearer) → 204. Takes it back. Idempotent.
pub async fn unmark(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(title_id): Path<String>,
) -> Response {
    choose(
        &state,
        (viewer.user.id, title_id),
        db::unmark_not_interested,
    )
    .await
}

/// `GET /api/not-interested` (Bearer) → `string[]`, the latest first, keeping
/// only the titles the caller may still see.
pub async fn list(State(state): State<SharedState>, viewer: AuthViewer) -> Answer {
    visible_ids(&state, viewer, |pool, uid| {
        let titles = db::not_interested(pool, uid)?;
        Ok(titles.into_iter().map(|(id, _)| id).collect())
    })
    .await
}
