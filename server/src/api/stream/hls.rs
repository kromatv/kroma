//! The catalogue's HLS routes: an item's media playlist for one (mode, anchor,
//! audio) session and the child init/segment files ffmpeg writes for it.

use axum::extract::State;
use axum::http::{header, HeaderMap, StatusCode, Uri};
use axum::response::{IntoResponse, Redirect, Response};

use kroma_media::hls::{HlsEngine, Refusal, Variant};
use kroma_media::program::{self, Opening, Session, Wanted};
use tracing::info;

use crate::api::error::json_error;
use crate::state::SharedState;

use super::hls_child::HlsChild;
use super::hls_master::{in_place, seconds_left, starts_at, Master};
use super::hls_wanted::HlsWanted;
use super::media_file::mounted_file;
use super::subtitle_steps::beside;

const MASTER: &str = "index.m3u8";
const PARTS: &str = "parts.m3u8";
const STOCKED: &str = "stocked.m3u8";
const SUBTITLES: &str = "subtitles.m3u8";
const INIT: &str = "init.mp4";
const FOR_A_TV: &str = "cast=1";

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/index.m3u8` (mode = an audio
/// treatment `copy`|`aac`|`aac-standard`|`aac-night`|`aac-boost`, optionally prefixed
/// `h264-` to re-encode the picture; anchor = start seconds for input `-ss`; audio =
/// audio-relative track index) → one media playlist muxing video with that single
/// audio track. Each (mode, anchor, audio) is its own session with its own child
/// URLs, so switching language means reloading with a different `audio`. A Google
/// Cast TV is answered a master playlist over [`hls_media`] that names the
/// codecs: some of the players such a TV runs refuse any stream that does not.
pub async fn hls_master(
    State(state): State<SharedState>,
    headers: HeaderMap,
    wanted: HlsWanted,
) -> Result<Response, Response> {
    if wanted.is_elsewhere() {
        return Ok(redirect(&wanted, MASTER));
    }
    if let Some(tv) = &wanted.tv {
        tv.open(&state);
    }
    let file = mounted_file(&wanted.item).await?;
    let (program, asked, sink) = (wanted.program(), wanted.over(file), wanted.sink.clone());
    let playlist = program
        .master(&state.hls, &asked, sink)
        .await
        .map_err(refused)?;
    let master = Master {
        media: media_of(&wanted),
        variant: named_for_a_tv(&state.hls, &wanted, &headers).await,
        subtitles: subtitles_of(&wanted, playlist.headers()),
    };
    Ok(master.around(playlist))
}

/// `POST /api/items/:id/hls/:mode/:anchor/:audio/index.m3u8` → a 202 at once,
/// and the film [`hls_master`] would play is made ready behind it, before anyone
/// pressed Play. Nothing is made ready where that would cost the server more than
/// reading the file.
pub async fn hls_get_ready(
    State(state): State<SharedState>,
    wanted: HlsWanted,
) -> Result<StatusCode, Response> {
    let file = mounted_file(&wanted.item).await?.to_owned();
    tokio::spawn(async move {
        let program = wanted.program();
        let unopened = Wanted {
            opener: None,
            ..wanted.over(&file)
        };
        let _ = state.hls.get_ready(program.asked(&unopened)).await;
    });
    Ok(StatusCode::ACCEPTED)
}

async fn named_for_a_tv(
    engine: &HlsEngine,
    wanted: &HlsWanted,
    headers: &HeaderMap,
) -> Option<Variant> {
    if !wanted.query.cast {
        return None;
    }
    let Session {
        mode,
        anchor,
        audio,
    } = wanted.session();
    let id = &wanted.item.id;
    let (init, _) = engine.file(id, mode, anchor, audio, INIT).await?;
    let variant = Variant::of(&init);
    let (mode, named) = (mode.token(), variant.as_ref().map(Variant::to_string));
    let agent = headers.get(header::USER_AGENT).and_then(|agent| agent.to_str().ok());
    info!(item = %id, mode, named, agent, "opened a film for a Google Cast TV");
    variant
}

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/parts.m3u8` → [`hls_master`]'s
/// media playlist with the opening of the film in parts of half a second, for a
/// player that takes parts which do not each begin on a keyframe. `stocked.m3u8`
/// beside it is the one for a Google Cast TV, answered once it lists all the
/// film such a TV wants before its first picture.
pub async fn hls_media(
    State(state): State<SharedState>,
    uri: Uri,
    wanted: HlsWanted,
) -> Result<Response, Response> {
    let is_stocked = uri.path().ends_with(STOCKED);
    if wanted.is_elsewhere() {
        return Ok(redirect(&wanted, if is_stocked { STOCKED } else { PARTS }));
    }
    if let Some(tv) = &wanted.tv {
        tv.admitted(&state)?;
    }
    let file = mounted_file(&wanted.item).await?;
    let (program, over, sink) = (wanted.program(), wanted.over(file), wanted.sink.clone());
    let answer = if is_stocked {
        program.stocked(&state.hls, &over, sink).await
    } else {
        program.parts(&state.hls, &over, sink).await
    }
    .map_err(refused)?;
    if let Some(tv) = wanted.tv {
        tokio::spawn(tv.wait(state));
    }
    Ok(answer)
}

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/subtitles.m3u8?subtitle=` → the
/// playlist of one subtitle for a Google Cast TV, in step with the
/// `stocked.m3u8` it is shown beside.
pub async fn hls_subtitles(
    State(state): State<SharedState>,
    wanted: HlsWanted,
) -> Result<Response, Response> {
    if wanted.is_elsewhere() {
        return Ok(redirect(&wanted, SUBTITLES));
    }
    let file = mounted_file(&wanted.item).await?;
    let film = wanted
        .program()
        .stocked(&state.hls, &wanted.over(file), wanted.sink.clone())
        .await
        .map_err(refused)?;
    let missing = || json_error(StatusCode::NOT_FOUND, "no subtitle to show");
    let cues = rendition(&wanted, film.headers()).ok_or_else(missing)?;
    let start = starts_at(film.headers());
    in_place(film, |film| {
        beside(film, start, |stretch| cues(&stretch.to_string()))
    })
    .await
    .ok_or_else(missing)
}

/// `GET /api/items/:id/hls/:mode/:anchor/:audio/parts/first` → [`hls_media`]'s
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
        wanted.query.cast.then(|| FOR_A_TV.to_string()),
    ];
    let path = kept
        .into_iter()
        .flatten()
        .fold(path_of(wanted, playlist), |path, kept| with(path, &kept));
    Redirect::temporary(&path).into_response()
}

fn with(mut address: String, parameter: &str) -> String {
    address.push(if address.contains('?') { '&' } else { '?' });
    address.push_str(parameter);
    address
}

fn media_of(wanted: &HlsWanted) -> String {
    match wanted.query.cast {
        true => with(path_of(wanted, STOCKED), FOR_A_TV),
        false => path_of(wanted, MASTER),
    }
}

fn subtitles_of(wanted: &HlsWanted, playlist: &HeaderMap) -> Option<String> {
    let whole = rendition(wanted, playlist)?;
    if !wanted.query.cast {
        return Some(whole("index.m3u8"));
    }
    let source = wanted.query.subtitle.as_ref()?;
    let address = with(path_of(wanted, SUBTITLES), &format!("subtitle={source}"));
    Some(with(address, FOR_A_TV))
}

fn rendition<'a>(
    wanted: &'a HlsWanted,
    playlist: &HeaderMap,
) -> Option<impl Fn(&str) -> String + use<'a>> {
    let source = wanted.query.subtitle.as_ref()?;
    let seconds = seconds_left(playlist)?;
    let (id, credential) = (&wanted.item.id, wanted.credential.query());
    Some(move |file: &str| {
        format!("/api/items/{id}/subtitles/{source}/{seconds}/{file}{credential}")
    })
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
/// segment is polled for until ffmpeg flushes it. A Google Cast TV is followed
/// by what it asks for here, and refused once an admin ended what it plays.
pub async fn hls_file(
    State(state): State<SharedState>,
    asked: HlsChild,
) -> Result<Response, Response> {
    if let Some(tv) = &asked.tv {
        tv.admitted(&state)?;
    }
    let answer = program::file(&state.hls, asked.child(), asked.sink.clone()).await;
    if answer.status().is_success() {
        asked.sent(state);
    }
    Ok(answer)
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
