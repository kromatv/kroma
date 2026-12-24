//! The flags a person sets on a title themselves: watched, and "Ma liste".

use axum::extract::State;
use axum::http::StatusCode;
use axum::Json;

use super::progress::overrule;
use super::saved::Saved;
use super::{choose, visible_ids};
use crate::api::util::Answer;
use crate::api::visibility::AuthViewer;
use crate::db;
use crate::state::SharedState;

/// `PUT /api/watched/:id` (Bearer) → 204. Marks the item watched and clears its
/// resume position (drops it from "Continue watching").
pub async fn mark_watched(
    State(state): State<SharedState>,
    Saved(title): Saved,
) -> Answer<StatusCode> {
    overrule(&state, title, db::mark_watched).await
}

/// `DELETE /api/watched/:id` (Bearer) → 204. Clears the watched flag.
pub async fn unmark_watched(
    State(state): State<SharedState>,
    Saved(title): Saved,
) -> Answer<StatusCode> {
    overrule(&state, title, db::unmark_watched).await
}

/// `GET /api/watched` (Bearer) → `string[]` (item ids the user marked watched).
pub async fn list_watched(
    State(state): State<SharedState>,
    viewer: AuthViewer,
) -> Answer<Json<Vec<String>>> {
    visible_ids(&state, viewer, db::list_watched).await
}

/// `PUT /api/my-list/:id` (Bearer) → 204. Adds a title to the user's list.
pub async fn add_to_list(
    State(state): State<SharedState>,
    Saved(title): Saved,
) -> Answer<StatusCode> {
    choose(&state, title, db::add_to_list).await
}

/// `DELETE /api/my-list/:id` (Bearer) → 204. Removes a title from the user's list.
pub async fn remove_from_list(
    State(state): State<SharedState>,
    Saved(title): Saved,
) -> Answer<StatusCode> {
    choose(&state, title, db::remove_from_list).await
}

/// `GET /api/my-list` (Bearer) → `string[]` (item ids in the user's list).
pub async fn list_my_list(
    State(state): State<SharedState>,
    viewer: AuthViewer,
) -> Answer<Json<Vec<String>>> {
    visible_ids(&state, viewer, db::list_my_list).await
}
