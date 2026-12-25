use axum::body::{to_bytes, Body};
use axum::extract::{Path, State};
use axum::http::{header, StatusCode};
use axum::response::Response;
use kroma_media::program::Session;
use kroma_media::Credential;

use crate::api::error::json_error;
use crate::api::media_ticket::{MediaViewer, TicketQuery};
use crate::api::visibility::{self, Title};
use crate::state::SharedState;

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

pub(super) fn master(
    mut response: Response,
    id: &str,
    source: &str,
    session: Session,
    credential: &Credential,
) -> Response {
    let seconds = |name| {
        response
            .headers()
            .get(name)?
            .to_str()
            .ok()?
            .parse::<f64>()
            .ok()
    };
    let start = seconds("X-Hls-Start").unwrap_or(0.0);
    let Some(duration) = seconds("X-Media-Duration").filter(|d| d.is_finite() && *d > start) else {
        return response;
    };
    let remaining = (duration - start).ceil() as u64;
    let query = credential.query();
    let media = format!(
        "/api/items/{id}/hls/{}/{}/{}/index.m3u8{query}",
        session.mode.token(),
        session.anchor,
        session.audio,
    );
    let subtitles = format!("/api/items/{id}/subtitles/{source}/{remaining}/index.m3u8{query}");
    let body = master_playlist(&media, &subtitles);
    response.headers_mut().remove(header::CONTENT_LENGTH);
    response.map(|_| Body::from(body))
}

fn master_playlist(media: &str, subtitles: &str) -> String {
    format!(
        "#EXTM3U\n#EXT-X-VERSION:7\n\
         #EXT-X-MEDIA:TYPE=SUBTITLES,GROUP-ID=\"subs\",NAME=\"Subtitles\",DEFAULT=YES,AUTOSELECT=YES,URI=\"{subtitles}\"\n\
         #EXT-X-STREAM-INF:BANDWIDTH=30000000,SUBTITLES=\"subs\"\n{media}\n"
    )
}

pub(super) async fn rendition(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path((id, source, duration, file)): Path<(String, String, u64, String)>,
    axum::extract::Query(ticket): axum::extract::Query<TicketQuery>,
) -> Result<Response, Response> {
    if !valid_source(&source) || duration == 0 {
        return Err(json_error(
            StatusCode::BAD_REQUEST,
            "invalid subtitle rendition",
        ));
    }
    visibility::gate(&state, &viewer, Title::Item(&id)).await?;
    match file.as_str() {
        "index.m3u8" => Ok(playlist(duration, &ticket.credential())),
        "cues.vtt" => cues(State(state), MediaViewer(viewer), (id, source)).await,
        _ => Err(json_error(
            StatusCode::NOT_FOUND,
            "subtitle rendition not found",
        )),
    }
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
) -> Result<Response, Response> {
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
    let body = timestamped_vtt(&bytes).ok_or_else(|| unusable("invalid WebVTT"))?;
    Ok(super::vtt_response(body.into_bytes()))
}

fn timestamped_vtt(bytes: &[u8]) -> Option<String> {
    let raw = std::str::from_utf8(bytes)
        .ok()?
        .trim_start_matches('\u{feff}');
    let mut lines = raw.lines();
    if !lines.next()?.starts_with("WEBVTT") {
        return None;
    }
    let cues = lines
        .filter(|line| !line.starts_with("X-TIMESTAMP-MAP="))
        .collect::<Vec<_>>()
        .join("\n");
    // Anchored remuxes retain source PTS (-copyts), including reused session cuts.
    Some(format!(
        "WEBVTT\nX-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0\n\n{}\n",
        cues.trim_start()
    ))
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

    async fn answered(start: &str, duration: &str) -> String {
        let video = Response::builder()
            .header("X-Hls-Start", start)
            .header("X-Media-Duration", duration)
            .body(Body::from("the video alone"))
            .unwrap();
        let session = Session {
            mode: kroma_media::hls::StreamMode::parse("copy").unwrap(),
            anchor: 0,
            audio: 0,
        };
        let credential = Credential::new("t", None);
        let master = master(video, "m1", "2", session, &credential);
        let bytes = to_bytes(master.into_body(), MAX_TRACK_BYTES).await;
        String::from_utf8(bytes.unwrap().to_vec()).unwrap()
    }

    #[tokio::test]
    async fn the_subtitles_last_as_long_as_what_is_left_of_the_title() {
        let master = answered("30.5", "90").await;

        assert!(
            master.contains("/api/items/m1/subtitles/2/60/index.m3u8"),
            "{master}"
        );
    }

    #[tokio::test]
    async fn a_title_with_no_end_or_nothing_left_keeps_the_video_alone() {
        for duration in ["inf", "30"] {
            assert_eq!(answered("30", duration).await, "the video alone");
        }
    }

    #[test]
    fn every_rendition_keeps_the_media_ticket() {
        let body = master_playlist("index.m3u8?t=token", "/subtitles/0/600/index.m3u8?t=token");
        assert!(body.contains("TYPE=SUBTITLES"));
        assert_eq!(body.matches("t=token").count(), 2);
    }

    #[test]
    fn cues_keep_the_absolute_source_clock_after_a_resume_or_session_cut() {
        let body = timestamped_vtt(b"WEBVTT\n\n00:24:01.000 --> 00:24:03.000\nHello\n").unwrap();
        assert!(body.contains("X-TIMESTAMP-MAP=LOCAL:00:00:00.000,MPEGTS:0"));
        assert!(body.contains("00:24:01.000 --> 00:24:03.000\nHello"));
        assert!(!body.contains("00:00:01.000 -->"));
    }
}
