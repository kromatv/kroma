//! Provider artwork served by this server: the signed image route, and the
//! layer that points every JSON answer at it.

use axum::body::{to_bytes, Body};
use axum::extract::{Path, Request, State};
use axum::http::{header, StatusCode};
use axum::middleware::Next;
use axum::response::{IntoResponse, Response};
use axum::routing::get;
use axum::Router;

use crate::api::error::json_error;
use crate::infra::image::read_named_ahead;
use crate::services::remote_art::{self, Art};
use crate::state::SharedState;

pub fn routes() -> Router<SharedState> {
    Router::new().route("/images/tmdb/{signature}/{size}/{file}", get(image))
}

/// `GET /api/images/tmdb/:signature/:size/:file` → an image the provider
/// hosts, downloaded once under the `artwork` purpose and served from disk
/// after that. Public, as an `<img>` sends no bearer, and answered only for a
/// path this server signed. Sent under a policy that runs nothing in it.
pub async fn image(
    State(state): State<SharedState>,
    Path((signature, size, file)): Path<(String, String, String)>,
) -> Response {
    let Some(art) = Art::parse(&size, &file) else {
        return json_error(StatusCode::BAD_REQUEST, "invalid image name");
    };
    if !art.signed_by(&state.media_ticket_key, &signature) {
        return json_error(StatusCode::FORBIDDEN, "not an image this server named");
    }
    served(&state, art).await
}

/// `art` from the disk, downloaded there first when it is not kept yet.
pub(super) async fn served(state: &SharedState, art: Art<'_>) -> Response {
    let picture = remote_art::picture(&state.config.data_dir, remote_art::PROVIDER, art).await;
    match picture {
        Some(bytes) => inert_picture(
            art.content_type(),
            "public, max-age=31536000, immutable",
            bytes,
        ),
        None => json_error(StatusCode::NOT_FOUND, "image not found"),
    }
}

/// A picture another host made, sent under a policy that runs nothing in it.
pub(super) fn inert_picture(media_type: &'static str, kept: &'static str, bytes: Vec<u8>) -> Response {
    (
        [
            (header::CONTENT_TYPE, media_type),
            (header::CACHE_CONTROL, kept),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff"),
            (
                header::CONTENT_SECURITY_POLICY,
                "default-src 'none'; style-src 'unsafe-inline'; sandbox",
            ),
        ],
        bytes,
    )
        .into_response()
}

/// Replaces every provider image URL in a JSON answer with this server's path
/// for it, so no client is handed an address that makes its device ask the
/// provider. The pictures the answer names are read behind it, the provider's
/// downloaded when they are not kept yet, before the client asks for them.
pub async fn serve_art(State(state): State<SharedState>, req: Request, next: Next) -> Response {
    let res = next.run(req).await;
    let json = res
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.starts_with("application/json"));
    if !json {
        return res;
    }
    let (mut parts, body) = res.into_parts();
    let Ok(bytes) = to_bytes(body, usize::MAX).await else {
        return json_error(StatusCode::INTERNAL_SERVER_ERROR, "response body failed");
    };
    let answer = std::str::from_utf8(&bytes).unwrap_or_default();
    read_named_ahead(&state.config.data_dir, answer);
    let Some(text) = remote_art::rewrite(&state.media_ticket_key, answer) else {
        return Response::from_parts(parts, Body::from(bytes));
    };
    if state.config.tmdb_enrich {
        let named = remote_art::first_named_in(&state.media_ticket_key, &text);
        remote_art::fetch_ahead(&state.config.data_dir, remote_art::PROVIDER, &named);
    }
    parts.headers.remove(header::CONTENT_LENGTH);
    Response::from_parts(parts, Body::from(text))
}
