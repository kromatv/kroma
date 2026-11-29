//! The chapters the player's progress bar draws.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};
use serde::Serialize;

use crate::api::error::json_error;
use crate::api::util::blocking;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::model::Chapter;
use crate::services::chapters;
use crate::state::SharedState;

/// Gated by the session middleware in [`super`], like the item they belong to.
pub fn routes() -> Router<SharedState> {
    Router::new().route("/items/{id}/chapters", get(list_chapters))
}

#[derive(Serialize)]
struct Chapters {
    chapters: Vec<Chapter>,
}

/// `GET /api/items/:id/chapters` → `{ chapters }`, those of the file `/stream`
/// serves without `?file`, sorted by start; empty when the item has none.
pub async fn list_chapters(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    visibility::gate(&state, &viewer, Title::Item(&id)).await?;
    let (pool, ffprobe) = (state.db.clone(), state.ffprobe_available);
    let chapters = blocking(move || chapters::for_item(&pool, ffprobe, &id))
        .await?
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "item not found"))?;
    Ok(Json(Chapters { chapters }).into_response())
}
