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
use crate::api::visibility::item_in_scope;
use crate::model::MediaItem;
use crate::services::playback;
use crate::services::settings;
use crate::services::video_engine;
use crate::state::SharedState;
use axum::routing::{get, post};
use axum::Router;
use kroma_media::stream::stream_file;

mod download;
mod external_subtitles;
mod hls;
mod hls_child;
mod hls_master;
mod hls_query;
mod hls_wanted;
#[cfg(test)]
mod it_live_previews;
#[cfg(test)]
mod it_previews;
mod live_preview;
mod media_file;
mod native_subtitles;
mod preview;
mod subtitle_pictures;
mod subtitle_steps;
mod subtitle_track;

pub(crate) use external_subtitles::convert_ahead;
use download::{
    discard_download, download_item, download_lane, give_up_small, prepare_download, small_offer,
};
use hls::{hls_beginning, hls_file, hls_get_ready, hls_master, hls_media, hls_subtitles};
pub(crate) use media_file::file_of;
pub(crate) use subtitle_track::extract_webvtt;
use subtitle_track::{subtitles, vtt_response};

fn byte_sink(
    state: &SharedState,
    headers: &HeaderMap,
    addr: &SocketAddr,
) -> crate::infra::metrics::ByteSink {
    state.metrics.sink(is_near(state, headers, addr))
}

fn is_near(state: &SharedState, headers: &HeaderMap, addr: &SocketAddr) -> bool {
    let ip = client_ip(headers, addr, &state.config.trusted_proxies);
    playback::is_lan(&ip, &settings::local_networks(&state.settings))
}

/// Direct-play streaming, HLS remux, storyboard previews and subtitle tracks.
/// Outside the session middleware because a `<video>` / hls.js element can't
/// attach a bearer to the URLs it fetches, and gated instead by
/// [`MediaViewer`]: every request names an account, and that account's library
/// grant decides what it may read (ACCT-35).
pub fn routes() -> Router<SharedState> {
    let hls = Router::new()
        .route("/index.m3u8", get(hls_master).post(hls_get_ready))
        .route("/parts.m3u8", get(hls_media))
        .route("/stocked.m3u8", get(hls_media))
        .route("/subtitles.m3u8", get(hls_subtitles))
        .route("/parts/first", get(hls_beginning))
        .route("/{file}", get(hls_file));
    Router::new()
        .route("/items/{id}/stream", get(stream_item))
        .nest("/items/{id}/hls/{mode}/{anchor}/{audio}", hls)
        .route("/items/{id}/storyboard", get(storyboard))
        .route("/items/{id}/storyboard.img", get(storyboard_image))
        .merge(preview_routes())
        .route("/items/{id}/subtitles/{track}", get(subtitles))
        .route(
            "/items/{id}/subtitles/{track}/pictures/{seconds}/{nth}",
            get(subtitle_pictures::subtitle_pictures),
        )
        .route(
            "/items/{id}/subtitles/{track}/{duration}/{file}",
            get(native_subtitles::rendition),
        )
}

fn preview_routes() -> Router<SharedState> {
    Router::new()
        .route("/items/{id}/preview", get(preview::item_preview))
        .route("/shows/{id}/preview", get(preview::show_preview))
        .route("/items/{id}/preview/live.m3u8", get(live_preview::item_live_preview))
        .route("/shows/{id}/preview/live.m3u8", get(live_preview::show_live_preview))
        .route(
            "/items/{id}/preview/live/{track}/{file}",
            get(live_preview::live_preview_file),
        )
}

/// Session-gated media routes: the download is a plain fetch, so it can carry a
/// bearer - and must, because each call holds an ffmpeg for a whole film.
pub fn protected_routes() -> Router<SharedState> {
    Router::new()
        .route("/items/{id}/download", get(download_item))
        .route("/items/{id}/download/lane", get(download_lane))
        .route(
            "/items/{id}/download/prepare",
            post(prepare_download).delete(discard_download),
        )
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
    let item = item_in_scope(&state, &viewer, id).await?;
    let sink = byte_sink(&state, &headers, &addr);
    Ok(match pick_file_path(&item, q.file.as_deref()) {
        Some(path) => stream_file(std::path::Path::new(&path), &headers, sink).await,
        None => json_error(StatusCode::NOT_FOUND, "demo item has no media"),
    })
}

fn pick_file_path(item: &MediaItem, file_id: Option<&str>) -> Option<String> {
    let version = file_id.and_then(|id| item.files.iter().find(|file| file.id == id));
    version
        .map_or(&item.abs_path, |file| &file.abs_path)
        .clone()
}

/// `GET /api/items/:id/storyboard` → the sprite-sheet manifest mapping a cursor
/// time to a tile. 202 `{"status":"pending"}` while generating (the client polls).
pub async fn storyboard(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    use crate::infra::storyboard::Status;
    let item = item_in_scope(&state, &viewer, id).await?;
    Ok(match state.storyboard.get(&item, video_engine::offered(&state)).await {
        Status::Ready(m) => {
            json_no_store(StatusCode::OK, serde_json::to_vec(&m).unwrap_or_default())
        }
        Status::Pending => json_no_store(StatusCode::ACCEPTED, br#"{"status":"pending"}"#.to_vec()),
        Status::Unavailable => json_error(StatusCode::NOT_FOUND, "storyboard unavailable"),
    })
}

/// `GET /api/items/:id/storyboard.img` → the cached sprite sheet, 404 until it is
/// generated. Cached immutably; the manifest's `?v=<key>` busts it.
pub async fn storyboard_image(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path(id): Path<String>,
) -> Result<Response, Response> {
    let item = item_in_scope(&state, &viewer, id).await?;
    Ok(match state.storyboard.sheet(&item).await {
        Some((bytes, content_type)) => Response::builder()
            .header(header::CONTENT_TYPE, content_type)
            .header(header::CACHE_CONTROL, "public, max-age=31536000, immutable")
            .body(Body::from(bytes))
            .unwrap(),
        None => json_error(StatusCode::NOT_FOUND, "storyboard not generated"),
    })
}

fn json_no_store(status: StatusCode, body: Vec<u8>) -> Response {
    Response::builder()
        .status(status)
        .header(header::CONTENT_TYPE, "application/json")
        .header(header::CACHE_CONTROL, "no-store")
        .body(Body::from(body))
        .unwrap()
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::model::MediaFile;

    #[test]
    fn a_version_asked_for_by_its_file_is_the_one_streamed() {
        let version = |id: &str| MediaFile {
            id: id.into(),
            abs_path: Some(format!("/films/{id}.mkv")),
            ..MediaFile::default()
        };
        let item = MediaItem {
            abs_path: Some("/films/4k.mkv".into()),
            files: vec![version("4k"), version("hd")],
            ..MediaItem::default()
        };
        let picked = |file| pick_file_path(&item, file).unwrap();

        assert_eq!(picked(Some("hd")), "/films/hd.mkv");
        assert_eq!(picked(None), "/films/4k.mkv");
        assert_eq!(picked(Some("gone")), "/films/4k.mkv");
    }
}
