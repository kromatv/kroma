//! What is on screen while a title plays.

use axum::extract::{Path, State};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};

use crate::api::util::blocking;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::services::on_screen;
use crate::state::SharedState;

pub fn routes() -> Router<SharedState> {
    Router::new().route("/items/{id}/on-screen", get(of_item))
}

/// `GET /api/items/:id/on-screen` → `{ songs? }`, each with its bounds in the file
/// `/stream` serves without `?file`, in their order. `songs` is absent while nobody
/// has looked for them.
pub async fn of_item(
    State(state): State<SharedState>,
    AuthViewer(viewer): AuthViewer,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    visibility::gate(&state, &viewer, Title::Item(&id)).await?;
    let pool = state.db.clone();
    let found = blocking(move || on_screen::for_item(&pool, &id))
        .await?
        .ok_or_else(visibility::out_of_scope)?;
    Ok(Json(found).into_response())
}
