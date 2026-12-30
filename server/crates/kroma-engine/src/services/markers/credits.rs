//! Credits detection for ONE film, the unit of work of the pipeline `credits`
//! stage. Two sources: the file's chapters (the studio's own cut, when it has
//! one at the credits) and, when the `introDetection` setting allows the heavy
//! pass, the picture itself, which also decides which chapter, if any, opens
//! the credits (see `film_tail`).

use std::path::Path;

use anyhow::{Result, ensure};
use kroma_media::ffmpeg_gate::Footprint;
use kroma_media::ffmpeg_run::Terms;

use super::film_tail::{ChapterCut, FilmTail};
use super::fmt_ms;
use super::video;
use crate::db;
use crate::infra::probe::{Chapter, credits_from_last_chapter, markers_from_chapters, probe_file};
use crate::model::{MarkerKind, MediaItem};
use crate::services::jobs::JobContext;
use crate::services::video_engine::offered;

/// Bumped whenever the way a film's credits are read changes, so the
/// pipeline reads every film again.
pub const DETECTION_VERSION: &str = "2";

/// Detect where `item`'s credits start and write the marker. Reads the
/// `introDetection` setting on each call: `off` does nothing, `chapters` reads
/// the chapter cut only, `fingerprint` adds the picture scan. Returns whether a
/// marker was written, or an error for a run cancelled before it was known.
pub fn detect_movie(ctx: &JobContext, item: &MediaItem) -> Result<bool> {
    let mode = ctx.state.settings.get_str("introDetection");
    if mode == "off" {
        return Ok(false);
    }
    let Some(path) = item.abs_path.as_deref() else { return Ok(false) };
    let probe = probe_file(Path::new(path), ctx.state.ffprobe.is_available()).unwrap_or_default();
    let mut durations = [probe.duration_ms, item.duration_ms].into_iter().flatten();
    let Some(duration_ms) = durations.find(|ms| *ms > 0) else {
        return Ok(false);
    };
    let cut = chapter_cut(&probe.chapters, duration_ms);
    let tail = if mode == "fingerprint" {
        scan(ctx, item, duration_ms)
    } else {
        None
    };
    ensure!(!ctx.cancelled(), "cancelled");
    let found = match tail {
        Some(tail) => tail.credits_with(&cut),
        None => cut.alone.map(|(start, end)| (start, end, "chapters")),
    };
    found.map_or(Ok(false), |found| write(ctx, item, found))
}

fn chapter_cut(chapters: &[Chapter], duration_ms: u64) -> ChapterCut {
    let titled = markers_from_chapters(chapters, Some(duration_ms))
        .into_iter()
        .find(|(kind, _, _)| *kind == MarkerKind::Credits)
        .map(|(_, start, end)| (start, end));
    ChapterCut {
        starts: chapters.iter().map(|c| c.start_ms).collect(),
        titled,
        alone: titled.or_else(|| credits_from_last_chapter(chapters, duration_ms)),
    }
}

fn scan(ctx: &JobContext, item: &MediaItem, duration_ms: u64) -> Option<FilmTail> {
    let path = Path::new(item.abs_path.as_deref()?);
    let stop = || ctx.cancelled();
    let terms = Terms::unhurried(Footprint::decoding(item.video.as_ref()), &stop);
    match video::scan_film_tail(path, duration_ms, (offered(&ctx.state), &terms)) {
        Ok(tail) => Some(tail),
        Err(e) => {
            ctx.warn(format!("  {}: picture scan failed: {e:#}", item.title));
            None
        }
    }
}

fn write(
    ctx: &JobContext,
    item: &MediaItem,
    (start, end, source): (u64, u64, &str),
) -> Result<bool> {
    ctx.info(format!(
        "  + credits {} {}-{} ({source})",
        item.title,
        fmt_ms(start),
        fmt_ms(end)
    ));
    db::set_marker(
        &ctx.state.db,
        &item.id,
        MarkerKind::Credits,
        start,
        end,
        source,
    )?;
    Ok(true)
}

#[cfg(test)]
mod tests;
