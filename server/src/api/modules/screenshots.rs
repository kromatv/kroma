//! The pictures a module shows in the Store, served by this server.

use axum::extract::{Path, State};
use axum::http::StatusCode;
use axum::response::Response;
use axum::routing::get;
use axum::Router;
use kroma_module_store::screenshots;

use crate::api::error::json_error;
use crate::api::remote_art::inert_picture;
use crate::api::util::blocking;
use crate::state::SharedState;

const ONE_DAY: &str = "private, max-age=86400";

pub fn routes() -> Router<SharedState> {
    Router::new().route("/images/module/{signature}/{address}", get(screenshot))
}

/// `GET /api/images/module/:signature/:address` → a picture of its pages a
/// module shows in the Store, fetched from the host its registry names. Public,
/// as an `<img>` sends no bearer, and answered only for a path this server
/// signed. Sent under a policy that runs nothing in it.
async fn screenshot(
    State(state): State<SharedState>,
    Path((signature, address)): Path<(String, String)>,
) -> Response {
    let Some(address) = screenshots::named(&state.media_ticket_key, &signature, &address) else {
        return json_error(StatusCode::FORBIDDEN, "not a picture this server named");
    };
    match blocking(move || Ok(screenshots::picture(&address))).await {
        Ok(Some(picture)) => inert_picture(picture.media_type, ONE_DAY, picture.bytes),
        _ => json_error(StatusCode::NOT_FOUND, "picture not found"),
    }
}

#[cfg(test)]
mod tests;
