//! The clip of a title whose own is not made yet, read from its film while it plays.

use std::io::Cursor;
use std::net::SocketAddr;

use axum::extract::{ConnectInfo, FromRequestParts, Path, State};
use axum::http::{header, HeaderMap, HeaderValue};
use axum::response::{IntoResponse, Response};
use kroma_media::stream::metered_body;
use tokio::task::spawn_blocking;

use super::preview::{not_made, Asked, NOT_KEPT};
use super::{byte_sink, is_near};
use crate::api::media_ticket::MediaViewer;
use crate::api::visibility::item_in_scope;
use crate::infra::previews::heard_in;
use crate::model::MediaItem;
use crate::services::live_clips::{are_shown_to, clip, is_light, Line, Viewer};
use crate::state::SharedState;

const PLAYLIST: HeaderValue = HeaderValue::from_static("application/vnd.apple.mpegurl");
const VIDEO: HeaderValue = HeaderValue::from_static("video/mp4");
const KEPT_A_WHILE: HeaderValue = HeaderValue::from_static("private, max-age=600");

/// One of the files of a clip, and who asks for it.
#[derive(FromRequestParts)]
#[from_request(state(SharedState))]
pub struct AskedFile {
    viewer: MediaViewer,
    place: Path<(String, u32, String)>,
    addr: ConnectInfo<SocketAddr>,
    headers: HeaderMap,
}

/// `GET /api/items/:id/preview/live.m3u8` → the playlist of about 45 seconds of the
/// title, taken from its film as they are and heard in the language `?audio=` names, for
/// a title whose clip is not made yet. 404, or 204 with `?quiet=true`, where the film cannot
/// be read that way, or is too heavy for the way the viewer reaches the server.
pub async fn item_live_preview(
    State(state): State<SharedState>,
    asked: Asked,
) -> Result<Response, Response> {
    let item = asked.item(&state).await?;
    let playlist = playlist(&state, &item, &asked).await;
    playlist.ok_or_else(|| asked.no_clip())
}

/// `GET /api/shows/:id/preview/live.m3u8` → [`item_live_preview`] of the show's opening
/// episode.
pub async fn show_live_preview(
    State(state): State<SharedState>,
    asked: Asked,
) -> Result<Response, Response> {
    let episode = asked.opening(&state).await?;
    let playlist = playlist(&state, &episode, &asked).await;
    playlist.ok_or_else(|| asked.no_clip())
}

/// `GET /api/items/:id/preview/live/:track/:file` → one of the files such a playlist
/// lists.
pub async fn live_preview_file(
    State(state): State<SharedState>,
    asked: AskedFile,
) -> Result<Response, Response> {
    let (MediaViewer(viewer), Path((id, track, file))) = (asked.viewer, asked.place);
    let item = item_in_scope(&state, &viewer, id).await?;
    if !are_shown_to(&state, &viewer.user) {
        return Err(not_made());
    }
    let live = clip(&state, &item, track).await.ok_or_else(not_made)?;
    let read = spawn_blocking(move || live.file(&file)).await;
    let bytes = read.ok().and_then(Result::ok).flatten().ok_or_else(not_made)?;
    let told = [
        (header::CONTENT_TYPE, VIDEO),
        (header::CONTENT_LENGTH, bytes.len().into()),
        (header::CACHE_CONTROL, KEPT_A_WHILE),
    ];
    let sink = byte_sink(&state, &asked.headers, &asked.addr);
    Ok((told, metered_body(Cursor::new(bytes), sink)).into_response())
}

async fn playlist(state: &SharedState, item: &MediaItem, asked: &Asked) -> Option<Response> {
    let line = match is_near(state, &asked.headers, &asked.addr) {
        true => Line::HOME,
        false => Line::AWAY,
    };
    let viewer = Viewer {
        line,
        av1: asked.wanted.av1,
    };
    if !are_shown_to(state, &asked.viewer.0.user) || !is_light(item, viewer) {
        return None;
    }
    let track = heard_in(item, asked.wanted.audio.as_deref()).unwrap_or(0);
    let live = clip(state, item, track).await?;
    let (id, credential) = (&item.id, asked.ticket.credential());
    let ticket = credential.query();
    let address = |file: &str| format!("/api/items/{id}/preview/live/{track}/{file}{ticket}");
    let told = [(header::CONTENT_TYPE, PLAYLIST), (header::CACHE_CONTROL, NOT_KEPT)];
    Some((told, live.playlist(address)).into_response())
}
