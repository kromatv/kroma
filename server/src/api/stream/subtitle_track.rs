use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, StatusCode};
use axum::response::Response;
use kroma_media::input;
use kroma_media::subtitles::Reading;
use tokio::sync::Semaphore;

use crate::api::error::json_error;
use crate::api::media_ticket::MediaViewer;
use crate::api::util::Answer;
use crate::api::visibility::item_in_scope;
use crate::infra::subtitles;
use crate::model::MediaItem;
use crate::services::video_engine;
use crate::state::SharedState;

use super::external_subtitles::nth_beside;
use super::media_file::file_of;

const EXTRACTIONS_AT_ONCE: usize = 4;

static EXTRACTIONS: Semaphore = Semaphore::const_new(EXTRACTIONS_AT_ONCE);

#[derive(Default)]
struct Departure(Arc<AtomicBool>);

impl Departure {
    fn flag(&self) -> Arc<AtomicBool> {
        Arc::clone(&self.0)
    }
}

impl Drop for Departure {
    fn drop(&mut self) {
        self.0.store(true, Ordering::Relaxed);
    }
}

/// `GET /api/items/:id/subtitles/:track` → one text subtitle track as WebVTT.
/// `track` is the 0-based subtitle index (a trailing `.vtt` is allowed): the
/// file's own tracks first, then the subtitle files beside it. Image subtitles
/// (PGS/VobSub) can't convert and return 404.
pub(super) async fn subtitles(
    State(state): State<SharedState>,
    MediaViewer(viewer): MediaViewer,
    Path((id, track)): Path<(String, String)>,
) -> Answer {
    let index = track
        .trim_end_matches(".vtt")
        .parse()
        .map_err(|_| json_error(StatusCode::BAD_REQUEST, "invalid subtitle index"))?;
    let item = item_in_scope(&state, &viewer, id).await?;
    let asked = Asked {
        item: &item,
        abs: file_of(&item)?,
        index,
    };
    let bytes = found(&state, &asked).await?.ok_or_else(|| {
        json_error(
            StatusCode::NOT_FOUND,
            "subtitle unavailable (image-based or missing)",
        )
    })?;
    Ok(vtt_response(bytes))
}

struct Asked<'a> {
    item: &'a MediaItem,
    abs: &'a str,
    index: usize,
}

async fn found(state: &SharedState, asked: &Asked<'_>) -> Result<Option<Vec<u8>>, Response> {
    if let Some(bytes) = beside(state, asked).await {
        return Ok(Some(bytes));
    }
    embedded(state, asked).await
}

async fn beside(state: &SharedState, asked: &Asked<'_>) -> Option<Vec<u8>> {
    let nth = asked.index.checked_sub(asked.item.subtitles.len())?;
    nth_beside(state, asked.abs, nth).await
}

async fn embedded(state: &SharedState, asked: &Asked<'_>) -> Result<Option<Vec<u8>>, Response> {
    let data_dir = state.config.data_dir.clone();
    let cache = cache_path(&data_dir, asked).await?;
    if let Ok(bytes) = tokio::fs::read(&cache).await {
        return Ok(Some(bytes));
    }
    // Cache miss: demux once and warm every text track. The per-file lock joins an
    // extraction already in flight instead of demuxing in parallel.
    warm_every_track(state, asked).await;
    if let Ok(bytes) = tokio::fs::read(&cache).await {
        return Ok(Some(bytes));
    }
    // `item.subtitles` metadata can be empty or stale, so the batch pass may not have
    // covered this index; extract it alone, codec-agnostically.
    Ok(extracted_alone(asked, &cache).await)
}

async fn cache_path(
    data_dir: &std::path::Path,
    asked: &Asked<'_>,
) -> Result<std::path::PathBuf, Response> {
    let (abs, data_dir, index) = (asked.abs.to_string(), data_dir.to_path_buf(), asked.index);
    let found = tokio::task::spawn_blocking(move || subtitles::cache_path(&data_dir, &abs, index));
    found.await.map_err(|_| json_error(StatusCode::INTERNAL_SERVER_ERROR, "subtitle cache error"))
}

async fn extracted_alone(asked: &Asked<'_>, cache: &std::path::Path) -> Option<Vec<u8>> {
    let bytes = extract_webvtt(asked.abs, asked.index).await?;
    let _ = tokio::fs::create_dir_all(cache.parent()?).await;
    let _ = tokio::fs::write(cache, &bytes).await;
    Some(bytes)
}

async fn warm_every_track(state: &SharedState, asked: &Asked<'_>) {
    let Ok(permit) = EXTRACTIONS.acquire().await else { return };
    let departure = Departure::default();
    let gone = departure.flag();
    let (abs, subs) = (asked.abs.to_string(), asked.item.subtitles.clone());
    let (data_dir, engine) = (state.config.data_dir.clone(), video_engine::offered(state));
    let _ = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        let reading = Reading { engine, cancel: &|| gone.load(Ordering::Relaxed) };
        subtitles::extract_pending_locked((&data_dir, &abs), &subs, &reading)
    })
    .await;
}

pub(super) fn vtt_response(bytes: Vec<u8>) -> Response {
    Response::builder()
        .header(header::CONTENT_TYPE, "text/vtt; charset=utf-8")
        .header(header::CACHE_CONTROL, "public, max-age=86400")
        .body(Body::from(bytes))
        .unwrap()
}

/// Transcodes one text subtitle stream to WebVTT, bounded by a timeout and by
/// the few extractions that run at once. This single-track variant backs
/// subtitle translation; playback extraction goes through
/// [`subtitles::extract_pending_locked`].
pub(crate) async fn extract_webvtt(path: &str, index: usize) -> Option<Vec<u8>> {
    let _permit = EXTRACTIONS.acquire().await.ok()?;
    let child = tokio::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin"])
        .args(input::file(path))
        .args(["-map", &format!("0:s:{index}"), "-f", "webvtt", "pipe:1"])
        .stdin(std::process::Stdio::null())
        .stdout(std::process::Stdio::piped())
        .stderr(std::process::Stdio::null())
        .kill_on_drop(true)
        .spawn()
        .ok()?;

    // On timeout the future is dropped, which via kill_on_drop kills ffmpeg.
    let budget = kroma_media::subtitles::timeout_for(path);
    let out = tokio::time::timeout(budget, child.wait_with_output()).await;
    let out = out.ok()?.ok()?;
    (out.status.success() && !out.stdout.is_empty()).then_some(out.stdout)
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::Ordering;

    use super::Departure;

    #[test]
    fn a_request_that_goes_away_marks_its_extraction_cancelled() {
        let departure = Departure::default();
        let gone = departure.flag();

        drop(departure);

        assert!(gone.load(Ordering::Relaxed));
    }
}
