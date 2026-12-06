use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Arc;

use axum::body::Body;
use axum::extract::{Path, State};
use axum::http::{header, StatusCode};
use axum::response::Response;
use kroma_media::input;
use tokio::sync::Semaphore;

use crate::api::error::json_error;
use crate::api::media_ticket::MediaViewer;
use crate::api::visibility;
use crate::infra::subtitles;
use crate::model::MediaItem;
use crate::state::SharedState;

use super::external_subtitles::nth_beside;
use super::load_item;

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
) -> Response {
    let index: usize = match track.trim_end_matches(".vtt").parse() {
        Ok(n) => n,
        Err(_) => return json_error(StatusCode::BAD_REQUEST, "invalid subtitle index"),
    };

    let Some(item) = load_item(&state, &viewer, id).await else {
        return visibility::out_of_scope();
    };
    let Some(abs) = item.abs_path.clone() else {
        return json_error(StatusCode::NOT_FOUND, "no media file for item");
    };

    if let Some(nth) = index.checked_sub(item.subtitles.len()) {
        if let Some(bytes) = nth_beside(&state, &abs, nth).await {
            return vtt_response(bytes);
        }
    }

    // Extracting a text subtitle reads the whole file (cues are interleaved), so
    // cache per (file, mtime, track). Computing the key stats the file, which on a
    // slow mount would block the tokio worker.
    let data_dir = state.config.data_dir.clone();
    let cache = {
        let (abs, data_dir) = (abs.clone(), data_dir.clone());
        match tokio::task::spawn_blocking(move || subtitles::cache_path(&data_dir, &abs, index))
            .await
        {
            Ok(p) => p,
            Err(_) => return json_error(StatusCode::INTERNAL_SERVER_ERROR, "subtitle cache error"),
        }
    };
    if let Ok(bytes) = tokio::fs::read(&cache).await {
        return vtt_response(bytes);
    }
    // Cache miss: demux once and warm every text track. The per-file lock joins an
    // extraction already in flight instead of demuxing in parallel.
    warm_every_track(&item, &abs, &data_dir).await;
    if let Ok(bytes) = tokio::fs::read(&cache).await {
        return vtt_response(bytes);
    }
    // `item.subtitles` metadata can be empty or stale, so the batch pass may not have
    // covered this index; extract it alone, codec-agnostically.
    if let Some(bytes) = extract_webvtt(&abs, index).await {
        if let Some(dir) = cache.parent() {
            let _ = tokio::fs::create_dir_all(dir).await;
        }
        let _ = tokio::fs::write(&cache, &bytes).await;
        return vtt_response(bytes);
    }
    json_error(
        StatusCode::NOT_FOUND,
        "subtitle unavailable (image-based or missing)",
    )
}

async fn warm_every_track(item: &MediaItem, abs: &str, data_dir: &std::path::Path) {
    let Ok(permit) = EXTRACTIONS.acquire().await else {
        return;
    };
    let departure = Departure::default();
    let gone = departure.flag();
    let subs = item.subtitles.clone();
    let (abs, data_dir) = (abs.to_string(), data_dir.to_path_buf());
    let _ = tokio::task::spawn_blocking(move || {
        let _permit = permit;
        subtitles::extract_pending_locked(&data_dir, &abs, &subs, &|| gone.load(Ordering::Relaxed))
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
    let out = tokio::time::timeout(budget, child.wait_with_output())
        .await
        .ok()?
        .ok()?;
    if out.status.success() && !out.stdout.is_empty() {
        Some(out.stdout)
    } else {
        None
    }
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
