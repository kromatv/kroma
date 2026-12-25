//! The catalogue's HLS routes: an item's media playlist for one (mode, anchor,
//! audio) session and the child init/segment files ffmpeg writes for it.

use std::net::SocketAddr;

use axum::extract::{ConnectInfo, Path, State};
use axum::http::{HeaderMap, StatusCode};
use axum::response::{IntoResponse, Redirect, Response};

use kroma_media::hls::{Refusal, StreamMode};
use kroma_media::program::{self, Opening, Session, Wanted};

use crate::api::error::json_error;
use crate::api::media_ticket::MediaViewer;
use crate::api::visibility::{self, Title};
use crate::state::SharedState;

use super::hls_wanted::HlsWanted;
use super::media_file::mounted_file;
use super::{byte_sink, native_subtitles};

const MASTER: &str = "index.m3u8";
const PARTS: &str = "parts.m3u8";

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/index.m3u8` (mode = an audio
/// treatment `copy`|`aac`|`aac-standard`|`aac-night`, optionally prefixed `h264-`
/// to re-encode the picture; anchor = start seconds for input `-ss`; audio =
/// audio-relative track index) → one media playlist muxing video with that single
/// audio track. Each (mode, anchor, audio) is its own session with its own child
/// URLs, so switching language means reloading with a different `audio`.
pub async fn hls_master(
    State(state): State<SharedState>,
    wanted: HlsWanted,
) -> Result<Response, Response> {
    if wanted.is_elsewhere() {
        return Ok(redirect(&wanted, MASTER));
    }
    let file = mounted_file(&wanted.item).await?;
    let (program, over, sink) = (wanted.program(), wanted.over(file), wanted.sink.clone());
    let Wanted {
        input,
        session,
        opener,
        credential,
    } = over;
    let playlist = if wanted.query.cast {
        program.stocked(&state.hls, &over, sink).await
    } else {
        program
            .master(&state.hls, input, session, opener, credential, sink)
            .await
    }
    .map_err(refused)?;
    Ok(match wanted.query.subtitle.as_deref() {
        Some(source) => native_subtitles::master(playlist, program.id, source, session, credential),
        None => playlist,
    })
}

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/parts.m3u8` → [`hls_master`]'s
/// playlist with the opening of the film in parts of half a second, for a player
/// that takes parts which do not each begin on a keyframe.
pub async fn hls_parts(
    State(state): State<SharedState>,
    wanted: HlsWanted,
) -> Result<Response, Response> {
    if wanted.is_elsewhere() {
        return Ok(redirect(&wanted, PARTS));
    }
    let file = mounted_file(&wanted.item).await?;
    wanted
        .program()
        .parts(&state.hls, &wanted.over(file), wanted.sink.clone())
        .await
        .map_err(refused)
}

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/parts/first` → [`hls_parts`]'s
/// playlist and the first seconds of film it lists, in one answer. Never a
/// redirect: the address of the playlist in it says which mode is played. With
/// `?ahead=1` it is asked for before anyone pressed Play, and refused where that
/// would cost the server more than reading the file.
pub async fn hls_beginning(
    State(state): State<SharedState>,
    wanted: HlsWanted,
) -> Result<Response, Response> {
    let file = mounted_file(&wanted.item).await?;
    let opening = Opening {
        wanted: wanted.over(file),
        address: &path_of(&wanted, PARTS),
        ahead: wanted.query.ahead,
    };
    wanted
        .program()
        .beginning(&state.hls, &opening, wanted.sink.clone())
        .await
        .map_err(refused)
}

// Redirected rather than served here: the effective mode owns the session and
// its segment URLs, so master and segments never disagree.
fn redirect(wanted: &HlsWanted, playlist: &str) -> Response {
    let subtitle = wanted.query.subtitle.as_ref();
    let kept = [
        subtitle.map(|source| format!("subtitle={source}")),
        wanted.query.cast.then(|| "cast=1".to_string()),
    ];
    let mut path = path_of(wanted, playlist);
    for parameter in kept.into_iter().flatten() {
        path.push(if path.contains('?') { '&' } else { '?' });
        path.push_str(&parameter);
    }
    Redirect::temporary(&path).into_response()
}

fn path_of(wanted: &HlsWanted, playlist: &str) -> String {
    let credential = wanted.credential.query();
    let folder = session_path(&wanted.item.id, wanted.session());
    format!("{folder}/{playlist}{credential}")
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
// escaping to sit in a path segment.
fn session_path(id: &str, session: Session) -> String {
    let Session {
        mode,
        anchor,
        audio,
    } = session;
    format!("/api/items/{id}/hls/{}/{anchor}/{audio}", mode.token())
}

#[cfg(test)]
mod tests;
