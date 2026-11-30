//! Credits detection for ONE film, the unit of work of the pipeline `credits`
//! stage. Two sources: the file's chapters (the studio's own cut, when it has
//! one at the credits) and, when the `introDetection` setting allows the heavy
//! pass, the picture itself, which also decides which chapter, if any, opens
//! the credits (see `film_tail`).

use std::path::Path;

use anyhow::Result;
use kroma_media::ffmpeg_gate::Footprint;

use super::film_tail::{ChapterCut, FilmTail};
use super::video;
use crate::db;
use crate::infra::probe::{Chapter, credits_from_last_chapter, markers_from_chapters, probe_file};
use crate::model::{MarkerKind, MediaItem};
use crate::services::jobs::JobContext;

/// Bumped whenever the way a film's credits are read changes, so the
/// pipeline reads every film again.
pub const DETECTION_VERSION: &str = "2";

/// Detect where `item`'s credits start and write the marker. Reads the
/// `introDetection` setting on each call: `off` does nothing, `chapters` reads
/// the chapter cut only, `fingerprint` adds the picture scan. Returns whether a
/// marker was written.
pub fn detect_movie(ctx: &JobContext, item: &MediaItem) -> Result<bool> {
    let mode = ctx.state.settings.get_str("introDetection", "chapters");
    if mode == "off" {
        return Ok(false);
    }
    let (Some(path), Some(duration_ms)) = (
        item.abs_path.as_deref(),
        item.duration_ms.filter(|d| *d > 0),
    ) else {
        return Ok(false);
    };
    let probe = probe_file(Path::new(path), ctx.state.ffprobe_available).unwrap_or_default();
    let duration_ms = probe.duration_ms.filter(|d| *d > 0).unwrap_or(duration_ms);
    let cut = chapter_cut(&probe.chapters, duration_ms);
    let tail = if mode == "fingerprint" && !ctx.cancelled() {
        scan(ctx, item, duration_ms)
    } else {
        None
    };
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
    match video::scan_film_tail(path, duration_ms, Footprint::decoding(item.video.as_ref())) {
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

fn fmt_ms(ms: u64) -> String {
    let secs = ms / 1000;
    format!("{}:{:02}", secs / 60, secs % 60)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::markers::test_support::{credits_clip, scene_clip};
    use crate::state::SharedState;
    use crate::test_support::{seed_library, seed_movie, test_state};

    fn film(state: &SharedState, at: &std::path::Path, duration_ms: u64) -> MediaItem {
        seed_library(state, "lib-movies", "movies");
        state
            .db
            .get()
            .unwrap()
            .execute(
                &format!(
                    "INSERT INTO items (id,kind,title,container,library,abs_path,duration_ms,added_at) \
                     VALUES ('f1','movie','A Film','mp4','lib-movies','{}',{duration_ms},'t')",
                    at.display()
                ),
                [],
            )
            .unwrap();
        crate::db::get_item(&state.db, "f1").unwrap().unwrap()
    }

    fn detecting(mode: &str) -> JobContext {
        let state = test_state();
        state.settings.set_patch(
            &state.db,
            [("introDetection".to_string(), serde_json::json!(mode))].into(),
        );
        JobContext::for_test(state)
    }

    fn marker_of(ctx: &JobContext) -> Option<crate::model::Marker> {
        let conn = ctx.state.db.get().unwrap();
        crate::db::markers_for_item(&conn, "f1")
            .unwrap()
            .into_iter()
            .find(|m| m.kind == MarkerKind::Credits)
    }

    fn chapter(start_ms: u64, end_ms: u64, title: &str) -> Chapter {
        Chapter {
            start_ms,
            end_ms,
            title: Some(title.to_string()),
        }
    }

    #[test]
    fn the_cut_names_the_titled_credits_and_lets_a_long_last_chapter_stand_in() {
        let titled = [
            chapter(0, 3_000_000, "Part 1"),
            chapter(3_000_000, 6_000_000, "Part 2"),
            chapter(6_000_000, 7_200_000, "End Credits"),
        ];
        let numbered = [
            chapter(0, 3_000_000, "Chapter 1"),
            chapter(3_000_000, 6_600_000, "Chapter 2"),
            chapter(6_600_000, 7_200_000, "Chapter 3"),
        ];

        let one = chapter_cut(&titled, 7_200_000);
        let two = chapter_cut(&numbered, 7_200_000);

        assert_eq!(one.starts, vec![0, 3_000_000, 6_000_000]);
        assert_eq!(one.titled, Some((6_000_000, 7_200_000)));
        assert_eq!(one.alone, one.titled);
        assert_eq!(two.titled, None);
        assert_eq!(two.alone, Some((6_600_000, 7_200_000)));
    }

    #[test]
    fn detection_off_writes_nothing_and_an_unprobed_film_waits() {
        let state = test_state();
        seed_movie(&state, "m1");
        let item = crate::db::get_item(&state.db, "m1").unwrap().unwrap();
        state.settings.set_patch(
            &state.db,
            [("introDetection".to_string(), serde_json::json!("off"))].into(),
        );
        let ctx = JobContext::for_test(state);

        assert!(!detect_movie(&ctx, &item).unwrap());

        ctx.state.settings.set_patch(
            &ctx.state.db,
            [("introDetection".to_string(), serde_json::json!("chapters"))].into(),
        );
        assert!(!detect_movie(&ctx, &item).unwrap());
    }

    #[test]
    fn the_picture_pass_writes_where_the_credits_it_found_begin() {
        let dir = kroma_testing::temp_dir("credits-film");
        let ctx = detecting("fingerprint");
        let item = film(&ctx.state, &credits_clip(dir.path(), 70), 70_000);

        assert!(detect_movie(&ctx, &item).unwrap());

        let marker = marker_of(&ctx).expect("a credits marker");
        assert_eq!(marker.start_ms, 0);
        assert_eq!(marker.end_ms, 70_000);
    }

    #[test]
    fn a_film_whose_picture_never_looks_like_credits_keeps_no_marker() {
        let dir = kroma_testing::temp_dir("credits-none");
        let ctx = detecting("fingerprint");
        let item = film(&ctx.state, &scene_clip(dir.path(), 70), 70_000);

        assert!(!detect_movie(&ctx, &item).unwrap());

        assert!(marker_of(&ctx).is_none());
    }

    #[test]
    fn a_picture_scan_that_fails_leaves_the_pass_standing() {
        let ctx = detecting("fingerprint");
        let item = film(
            &ctx.state,
            std::path::Path::new("/nowhere/absent.mkv"),
            70_000,
        );

        assert!(!detect_movie(&ctx, &item).unwrap());

        assert!(marker_of(&ctx).is_none());
    }

    #[test]
    fn the_chapter_cut_alone_never_pays_for_the_picture_scan() {
        let dir = kroma_testing::temp_dir("credits-chapters");
        let ctx = detecting("chapters");
        let item = film(&ctx.state, &credits_clip(dir.path(), 70), 70_000);

        assert!(!detect_movie(&ctx, &item).unwrap());

        assert!(marker_of(&ctx).is_none());
    }
}
