//! What is on screen while a title plays.

use axum::extract::{FromRequestParts, Path, State};
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::{Json, Router};

use crate::api::util::blocking;
use crate::api::visibility::{self, AuthViewer, Title};
use crate::i18n::ContentLocale;
use crate::services::on_screen;
use crate::state::SharedState;

/// What is asked about which title, by whom, and in which language.
#[derive(FromRequestParts)]
#[from_request(state(SharedState))]
pub struct Asked {
    viewer: AuthViewer,
    locale: ContentLocale,
    id: Path<String>,
}

pub fn routes() -> Router<SharedState> {
    Router::new().route("/items/{id}/on-screen", get(of_item))
}

/// `GET /api/items/:id/on-screen` → `{ cast?, songs? }`, with when each is on screen or
/// heard in the file `/stream` serves without `?file`. Either is absent while nobody
/// has looked for it.
pub async fn of_item(
    State(state): State<SharedState>,
    Asked { viewer, locale, id }: Asked,
) -> Result<Response, Response> {
    let (ContentLocale(locale), Path(id)) = (locale, id);
    visibility::gate(&state, &viewer.0, Title::Item(&id)).await?;
    let pool = state.db.clone();
    let found = blocking(move || on_screen::for_item(&pool, &id, locale))
        .await?
        .ok_or_else(visibility::out_of_scope)?;
    Ok(Json(found).into_response())
}
