use std::ops::Range;
use std::path::PathBuf;

use axum::extract::{Path, State};
use axum::http::{header, StatusCode};
use axum::response::{IntoResponse, Response};
use axum::Json;
use kroma_media::subtitles::pictures::{self, Stretch};
use kroma_media::VideoEngine;
use serde::Deserialize;

use crate::api::error::json_error;
use crate::api::media_ticket::MediaViewer;
use crate::api::visibility::item_in_scope;
use crate::services::video_engine;
use crate::state::SharedState;

use super::media_file::mounted_file;

const SHORTEST: i64 = 10;
const LONGEST: i64 = 6 * 3600;

#[derive(Debug, Deserialize)]
pub(super) struct Asked {
    id: String,
    track: usize,
    seconds: i64,
    nth: i64,
}

impl Asked {
    fn span(&self) -> Option<Range<i64>> {
        let lasting = self.seconds.clamp(SHORTEST, LONGEST) * 1000;
        let from = self.nth.checked_mul(lasting).filter(|from| *from >= 0)?;
        Some(from..from.checked_add(lasting)?)
    }
}

/// `GET /api/items/:id/subtitles/:track/pictures/:seconds/:nth` → what a
/// subtitle track made of pictures (Blu-ray, DVD) shows in the `nth` stretch of
/// that many seconds, each picture with its place on the frame.
pub(super) async fn subtitle_pictures(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path(asked): Path<Asked>,
) -> Result<Response, Response> {
    let invalid = || json_error(StatusCode::BAD_REQUEST, "invalid stretch");
    let span = asked.span().ok_or_else(invalid)?;
    if video_engine::given_to(&state, &viewer.user) != VideoEngine::Kv1 {
        return Err(json_error(StatusCode::NOT_FOUND, "not a subtitle track of pictures"));
    }
    let item = item_in_scope(&state, &viewer, asked.id).await?;
    let film = PathBuf::from(mounted_file(&item).await?);
    let stretch = drawn(film, (asked.track, span)).await?;
    let headers = [(header::CACHE_CONTROL, "public, max-age=86400")];
    Ok((headers, Json(stretch)).into_response())
}

async fn drawn(film: PathBuf, (track, span): (usize, Range<i64>)) -> Result<Stretch, Response> {
    let read = tokio::task::spawn_blocking(move || pictures::stretch(&film, track, span));
    let read = read.await.map_err(std::io::Error::other).and_then(|read| read);
    let failed = |_| json_error(StatusCode::INTERNAL_SERVER_ERROR, "the film could not be read");
    let missing = || json_error(StatusCode::NOT_FOUND, "not a subtitle track of pictures");
    read.map_err(failed)?.ok_or_else(missing)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn span(seconds: i64, nth: i64) -> Option<Range<i64>> {
        let id = String::new();
        Asked { id, track: 0, seconds, nth }.span()
    }

    #[test]
    fn the_stretches_of_a_track_follow_each_other() {
        assert_eq!(span(60, 0), Some(0..60_000));
        assert_eq!(span(60, 1), Some(60_000..120_000));
    }

    #[test]
    fn a_stretch_is_no_moment_and_no_longer_than_a_long_film() {
        assert_eq!(span(0, 0), Some(0..10_000));
        assert_eq!(span(86_400, 0), Some(0..21_600_000));
    }

    #[test]
    fn a_stretch_before_the_film_or_past_all_time_is_none() {
        assert_eq!(span(60, -1), None);
        assert_eq!(span(60, i64::MAX), None);
    }
}
