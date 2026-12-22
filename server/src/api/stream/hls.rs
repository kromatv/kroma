//! The catalogue's HLS routes: an item's media playlist for one (mode, anchor,
//! audio) session and the child init/segment files ffmpeg writes for it.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Redirect, Response};

use kroma_media::hls::{Refusal, StreamMode};
use kroma_media::program::{self, Program, Session};
use kroma_media::Credential;

use crate::api::error::json_error;
use crate::api::media_ticket::{opener, MediaViewer};
use crate::api::visibility::{self, Title};
use crate::model::MediaItem;
use crate::state::SharedState;

use super::hls_query::HlsQuery;
use super::{byte_sink, load_item, native_subtitles};

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/index.m3u8` (mode = an audio
/// treatment `copy`|`aac`|`aac-standard`|`aac-night`, optionally prefixed `h264-`
/// to re-encode the picture; anchor = start seconds for input `-ss`; audio =
/// audio-relative track index) → one media playlist muxing video with that single
/// audio track. Each (mode, anchor, audio) is its own session with its own child
/// URLs, so switching language means reloading with a different `audio`.
pub async fn hls_master(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path((id, mode, anchor, audio)): Path<(String, String, u64, u32)>,
    q: HlsQuery,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Result<Response, Response> {
    let asked = session_of(&mode, (anchor, audio), q.subtitle.as_deref())?;
    let item = load_item(&state, &viewer, id)
        .await
        .ok_or_else(visibility::out_of_scope)?;
    if let Some(elsewhere) = redirect(&item, asked, &q) {
        return Ok(elsewhere);
    }
    let file = mounted_file(&item).await?;
    let sink = byte_sink(&state, &headers, &addr);
    let ticket = opener(&state.media_ticket_key, &headers, &q.ticket);
    let (opener, credential) = (ticket.as_deref(), q.ticket.credential());
    let playlist = program_of(&item)
        .master(&state.hls, &file, asked, opener, &credential, sink)
        .await
        .map_err(refused)?;
    Ok(match q.subtitle.as_deref() {
        Some(source) => native_subtitles::master(playlist, &item.id, source, asked, &credential),
        None => playlist,
    })
}

fn session_of(
    mode: &str,
    (anchor, audio): (u64, u32),
    subtitle: Option<&str>,
) -> Result<Session, Response> {
    if subtitle.is_some_and(|source| !native_subtitles::valid_source(source)) {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "invalid subtitle source",
        ));
    }
    let mode =
        StreamMode::parse(mode).ok_or_else(|| json_error(StatusCode::BAD_REQUEST, "bad mode"))?;
    Ok(Session {
        mode,
        anchor,
        audio,
    })
}

fn program_of(item: &MediaItem) -> Program<'_> {
    Program {
        id: &item.id,
        video: item.video.as_ref(),
        audio_tracks: &item.audio_tracks,
        duration_ms: item.duration_ms,
    }
}

// Redirected rather than served here: the effective mode owns the session and
// its segment URLs, so master and segments never disagree.
fn redirect(item: &MediaItem, asked: Session, q: &HlsQuery) -> Option<Response> {
    let mode = program_of(item).effective_mode(asked.mode, asked.audio, &q.decoders);
    if mode == asked.mode {
        return None;
    }
    let credential = q.ticket.credential();
    let mut path = hls_master_path(&item.id, mode, asked.anchor, asked.audio, &credential);
    if let Some(subtitle) = &q.subtitle {
        path.push(if path.contains('?') { '&' } else { '?' });
        path.push_str("subtitle=");
        path.push_str(subtitle);
    }
    Some(Redirect::temporary(&path).into_response())
}

// Offline mount / moved file: fail in one stat instead of spawning ffmpeg and
// polling ~20s for a playlist that will never appear.
async fn mounted_file(item: &MediaItem) -> Result<String, Response> {
    let missing = |message| json_error(StatusCode::NOT_FOUND, message);
    let file = item
        .abs_path
        .clone()
        .ok_or_else(|| missing("no media file for item"))?;
    let looked_for = file.clone();
    let exists = tokio::task::spawn_blocking(move || std::path::Path::new(&looked_for).exists());
    if exists.await.unwrap_or(false) {
        return Ok(file);
    }
    Err(missing("media file unavailable (mount offline?)"))
}

fn refused(refusal: Refusal) -> Response {
    let (status, message) = match refusal {
        Refusal::Busy => (
            StatusCode::SERVICE_UNAVAILABLE,
            "the server is already playing as many streams as it can",
        ),
        Refusal::Unavailable => (
            StatusCode::INTERNAL_SERVER_ERROR,
            "HLS remux unavailable (is ffmpeg installed?)",
        ),
    };
    json_error(status, message)
}

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/:file` → a child file (init or
/// media segment) of the `(mode, anchor, audio)` session. A not-yet-produced
/// segment is polled for until ffmpeg flushes it.
pub async fn hls_file(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path((id, mode, anchor, audio, file)): Path<(String, String, u64, u32, String)>,
    ConnectInfo(addr): ConnectInfo<SocketAddr>,
    headers: HeaderMap,
) -> Response {
    let Some(mode) = StreamMode::parse(&mode) else {
        return json_error(StatusCode::BAD_REQUEST, "bad mode");
    };
    if let Err(resp) = visibility::gate(&state, &viewer, Title::Item(&id)).await {
        return resp;
    }
    let session = Session {
        mode,
        anchor,
        audio,
    };
    program::file(
        &state.hls,
        &id,
        session,
        &file,
        byte_sink(&state, &headers, &addr),
    )
    .await
}

// Item ids are hex `short_hash`es (optionally joined by a colon), so they need no
// escaping to sit in a path segment. The ticket is carried across because a
// redirect drops the query and the player would arrive with no credential.
fn hls_master_path(
    id: &str,
    mode: StreamMode,
    anchor: u64,
    audio: u32,
    credential: &Credential,
) -> String {
    format!(
        "/api/items/{id}/hls/{}/{anchor}/{audio}/index.m3u8{}",
        mode.token(),
        credential.query()
    )
}

#[cfg(test)]
mod tests;
