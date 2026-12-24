//! Media byte delivery: range-streamed original files, the from-zero HLS remux,
//! and on-demand WebVTT subtitle extraction. Bodies are media bytes / playlists.

use std::net::SocketAddr;

use axum::body::Body;
use axum::extract::{ConnectInfo, Path, Query, State};
use axum::http::{header, HeaderMap, StatusCode};
use axum::response::Response;
use serde::Deserialize;

use crate::api::error::json_error;
use crate::api::media_ticket::MediaViewer;
use crate::api::util::client_ip;
use crate::api::visibility::{self, Viewer};
use crate::model::MediaItem;
use crate::services::playback;
use crate::services::settings;
use crate::state::SharedState;
use axum::routing::{get, post};
use axum::Router;
use kroma_media::stream::stream_file;

mod download;
mod external_subtitles;
mod hls;
mod hls_query;
mod hls_wanted;
mod native_subtitles;
mod subtitle_track;

pub(crate) use external_subtitles::convert_ahead;
use download::{download_item, give_up_small, prepare_download, small_offer};
use hls::{hls_beginning, hls_file, hls_master, hls_parts};
pub(crate) use subtitle_track::extract_webvtt;
use subtitle_track::{subtitles, vtt_response};

fn byte_sink(
    state: &SharedState,
    headers: &HeaderMap,
    addr: &SocketAddr,
) -> crate::infra::metrics::ByteSink {
    let ip = client_ip(headers, addr, &state.config.trusted_proxies);
    let is_lan = playback::is_lan(&ip, &settings::local_networks(&state.settings));
    state.metrics.sink(is_lan)
}

/// Direct-play streaming, HLS remux, storyboard previews and subtitle tracks.
/// Outside the session middleware because a `<video>` / hls.js element can't
/// attach a bearer to the URLs it fetches, and gated instead by
/// [`MediaViewer`]: every request names an account, and that account's library
/// grant decides what it may read (ACCT-35).
pub fn routes() -> Router<SharedState> {
    Router::new()
        .route("/items/{id}/stream", get(stream_item))
        .route(
            "/items/{id}/hls/{mode}/{anchor}/{audio}/index.m3u8",
            get(hls_master),
        )
        .route(
            "/items/{id}/hls/{mode}/{anchor}/{audio}/parts.m3u8",
            get(hls_parts),
        )
        .route(
            "/items/{id}/hls/{mode}/{anchor}/{audio}/parts/first",
            get(hls_beginning),
        )
        .route(
            "/items/{id}/hls/{mode}/{anchor}/{audio}/{file}",
            get(hls_file),
        )
        .route("/items/{id}/storyboard", get(storyboard))
        .route("/items/{id}/storyboard.img", get(storyboard_image))
        .route("/items/{id}/subtitles/{track}", get(subtitles))
        .route(
            "/items/{id}/subtitles/{track}/{duration}/{file}",
            get(native_subtitles::rendition),
        )
}

/// Session-gated media routes: the download is a plain fetch, so it can carry a
/// bearer - and must, because each call holds an ffmpeg for a whole film.
pub fn protected_routes() -> Router<SharedState> {
    Router::new()
        .route("/items/{id}/download", get(download_item))
        .route("/items/{id}/download/prepare", post(prepare_download))
        .route(
            "/items/{id}/download/small",
            get(small_offer).delete(give_up_small),
        )
}

#[derive(Debug, Deserialize)]
pub struct StreamQuery {
    pub file: Option<String>,
}

/// `GET /api/items/:id/stream` (optional `?file=<fileId>`) → range-streamed
/// original file. Without `?file`, the item's default/best file is served.
pub async fn stream_item(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path(id): Path<String>,
    Query(q): Query<StreamQuery>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let item = load_item(&state, &viewer, id)
        .await
        .ok_or_else(visibility::out_of_scope)?;
    let sink = byte_sink(&state, &headers, &addr);
    Ok(match pick_file_path(&item, q.file.as_deref()) {
        Some(path) => stream_file(std::path::Path::new(&path), &headers, sink).await,
        None => json_error(StatusCode::NOT_FOUND, "demo item has no media"),
    })
}

fn pick_file_path(item: &MediaItem, file_id: Option<&str>) -> Option<String> {
    if let Some(fid) = file_id {
        if let Some(f) = item.files.iter().find(|f| f.id == fid) {
            return f.abs_path.clone();
        }
    }
    item.abs_path.clone()
}

pub(super) async fn load_item(
    state: &SharedState,
    viewer: &Viewer,
    id: String,
) -> Option<MediaItem> {
    visibility::item_in_scope(state, viewer, id).await
}

/// `GET /api/items/:id/storyboard` → the sprite-sheet manifest mapping a cursor
/// time to a tile. 202 `{"status":"pending"}` while generating (the client polls).
pub async fn storyboard(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path(id): Path<String>,
) -> Response {
    let Some(item) = load_item(&state, &viewer, id).await else {
        return visibility::out_of_scope();
    };
    use crate::infra::storyboard::Status;
    match state.storyboard.get(&item).await {
        Status::Ready(m) => {
            json_no_store(StatusCode::OK, serde_json::to_vec(&m).unwrap_or_default())
        }
        Status::Pending => json_no_store(StatusCode::ACCEPTED, br#"{"status":"pending"}"#.to_vec()),
        Status::Unavailable => json_error(StatusCode::NOT_FOUND, "storyboard unavailable"),
    }
}

/// `GET /api/items/:id/storyboard.img` → the cached sprite sheet, 404 until it is
/// generated. Cached immutably; the manifest's `?v=<key>` busts it.
pub async fn storyboard_image(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path(id): Path<String>,
) -> Response {
    let Some(item) = load_item(&state, &viewer, id).await else {
        return visibility::out_of_scope();
    };
    match state.storyboard.sheet(&item).await {
        Some((bytes, content_type)) => Response::builder()
            .header(header::CONTENT_TYPE, content_type)
            .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
            .body(Body::from(bytes))
            .unwrap(),
        None => json_error(StatusCode::NOT_FOUND, "storyboard not generated"),
    }
}

fn json_no_store(status: StatusCode, body: Vec<u8>) -> Response {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::CACHE_CONTROL, "no-store")
        .body(Body::from(body))
        .unwrap()
}
