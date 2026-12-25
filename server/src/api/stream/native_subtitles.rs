use axum::body::{to_bytes, Body};
use axum::extract::{Path, Query, State};
use axum::http::{header, StatusCode};
use axum::response::Response;
use kroma_media::Credential;

use crate::api::error::json_error;
use crate::api::media_ticket::{MediaViewer, TicketQuery};
use crate::api::visibility::{self, Title};
use crate::state::SharedState;

use super::subtitle_steps::Stretch;

const MAX_TRACK_BYTES: usize = 32 * 1024 * 1024;
const LONGEST_ID: usize = 128;

pub(super) fn valid_source(source: &str) -> bool {
    let generated = |id: &str| {
        (1..=LONGEST_ID).contains(&id.len())
            && id
                .bytes()
                .all(|b| b.is_ascii_alphanumeric() || b == b'_' || b == b'-')
    };
    source.parse::<usize>().is_ok() || source.strip_prefix("g:").is_some_and(generated)
}

pub(super) async fn rendition(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path((id, source, duration, file)): Path<(String, String, u64, String)>,
    Query(ticket): Query<TicketQuery>,
) -> Result<Response, Response> {
    if !valid_source(&source) || duration == 0 {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "invalid subtitle rendition",
        ));
    }
    visibility::gate(&state, &viewer, Title::Item(&id)).await?;
    if file == "index.m3u8" {
        return Ok(playlist(duration, &ticket.credential()));
    }
    let write = written(&file)
        .ok_or_else(|| json_error(StatusCode::NOT_FOUND, "subtitle rendition not found"))?;
    let cues = cues(State(state), MediaViewer(viewer), (id, source)).await?;
    Ok(super::vtt_response(write(&cues).into_bytes()))
}

fn written(file: &str) -> Option<impl Fn(&str) -> String> {
    let stretch = Stretch::named(file);
    (stretch.is_some() || file == "cues.vtt").then_some(move |cues: &str| match stretch {
        Some(stretch) => stretch.of(cues),
        None => on_the_source_clock(cues),
    })
}

fn playlist(duration: u64, credential: &Credential) -> Response {
    let body = format!(
        "#EXTM3U\n#EXT-X-VERSION:3\n#EXT-X-TARGETDURATION:{duration}\n\
         #EXT-X-MEDIA-SEQUENCE:0\n#EXT-X-PLAYLIST-TYPE:VOD\n\
         #EXTINF:{duration},\ncues.vtt{}\n#EXT-X-ENDLIST\n",
        credential.query(),
    );
    Response::builder()
        .header(header::CONTENT_TYPE, "application/vnd.apple.mpegurl")
        .header(header::CACHE_CONTROL, "no-store")
        .body(Body::from(body))
        .unwrap()
}

async fn cues(
    state: State<SharedState>,
    viewer: MediaViewer,
    (id, source): (String, String),
) -> Result<String, Response> {
    let track = match source.strip_prefix("g:") {
        Some(generated) => {
            let named = Path((id, generated.to_string()));
            crate::api::online_subs::file(state, viewer, named).await?
        }
        None => super::subtitles(state, viewer, Path((id, source))).await?,
    };
    let unusable = |message| json_error(StatusCode::UNPROCESSABLE_ENTITY, message);
    let bytes = to_bytes(track.into_body(), MAX_TRACK_BYTES)
        .await
        .map_err(|_| unusable("subtitle too large"))?;
    cues_in(&bytes).ok_or_else(|| unusable("invalid WebVTT"))
}

fn cues_in(vtt: &[u8]) -> Option<String> {
    let raw = std::str::from_utf8(vtt)
        .ok()?
        .trim_start_matches('\u{feff}');
    let mut lines = raw.lines();
    if !lines.next()?.starts_with("WEBVTT") {
        return None;
    }
    let cues: Vec<_> = lines
        .filter(|line| !line.starts_with("X-TIMESTAMP-MAP="))
        .collect();
    Some(cues.join("\n").trim_start().to_string())
}

// Anchored remuxes retain source PTS (-copyts), including reused session cuts.
fn on_the_source_clock(cues: &str) -> String {
    format!("WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n{cues}\n")
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn source_cannot_inject_playlist_lines_or_name_arbitrary_files() {
        assert!(valid_source("2"));
        assert!(valid_source("g:sub_123"));
        for source in ["", "g:", "g:../file", "2\n#EXT-X-ENDLIST", "g:a\"b"] {
            assert!(!valid_source(source));
        }
    }

    #[test]
    fn a_generated_source_is_named_by_at_most_128_letters() {
        let named = |length| valid_source(&format!("g:{}", "a".repeat(length)));

        assert_eq!((named(128), named(129)), (true, false));
    }

    #[test]
    fn cues_keep_the_absolute_source_clock_after_a_resume_or_session_cut() {
        let cues = cues_in(b"WEBVTT\n\n00:24:01.000 --> 00:24:03.000\nHello\n").unwrap();
        let body = on_the_source_clock(&cues);
        assert!(body.contains("X-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0"));
        assert!(body.contains("00:24:01.000 --> 00:24:03.000\nHello"));
        assert!(!body.contains("00:00:01.000 -->"));
    }
}
