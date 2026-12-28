//! The chapters of a title's default file, as the player's progress bar draws
//! them.

use std::path::Path;

use kroma_media::ffmpeg_gate::{self, Footprint};

use crate::db::{self, Pool};
use crate::infra::probe::{self, probe_file};
use crate::model::Chapter;

/// The chapters of the file `item_id` streams by default, sorted by start, or
/// `None` for an unknown item. Empty when the item has no file on disk, and for
/// a file probed before chapters were kept until [`read_the_files_probed_before`]
/// reaches it.
pub fn for_item(pool: &Pool, item_id: &str) -> anyhow::Result<Option<Vec<Chapter>>> {
    let Some(item) = db::get_item(pool, item_id)? else {
        return Ok(None);
    };
    let Some(file_id) = item.default_file_id else {
        return Ok(Some(Vec::new()));
    };
    let mut chapters = db::file_chapters(pool, &file_id)?.unwrap_or_default();
    chapters.sort_by_key(|chapter| chapter.start_ms);
    Ok(Some(chapters))
}

/// Probes again, one at a time through the media gate, every file probed before
/// chapters were kept, and keeps what each names. A file ffprobe was stopped on
/// is left for the next run.
pub fn read_the_files_probed_before(pool: &Pool, ffprobe: bool) -> anyhow::Result<()> {
    for (file_id, path) in db::files_without_chapters(pool)? {
        let probed = {
            let _permit = ffmpeg_gate::acquire(Footprint::LIGHT);
            probe_file(Path::new(&path), ffprobe)
        };
        let Some(result) = probed else { continue };
        store(pool, &file_id, &result.chapters)?;
    }
    Ok(())
}

/// Keeps `probed` as the chapters of `file_id`, a blank title left out, and
/// returns them as kept.
pub fn store(
    pool: &Pool,
    file_id: &str,
    probed: &[probe::Chapter],
) -> anyhow::Result<Vec<Chapter>> {
    let chapters: Vec<Chapter> = probed.iter().map(kept).collect();
    db::set_file_chapters(pool, file_id, &chapters)?;
    Ok(chapters)
}

fn kept(chapter: &probe::Chapter) -> Chapter {
    let title = chapter
        .title
        .as_deref()
        .map(str::trim)
        .filter(|title| !title.is_empty());
    Chapter {
        start_ms: chapter.start_ms,
        end_ms: chapter.end_ms,
        title: title.map(String::from),
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::test_support::{seed_movie, test_state};

    fn probed(start_ms: u64, end_ms: u64, title: Option<&str>) -> probe::Chapter {
        probe::Chapter {
            start_ms,
            end_ms,
            title: title.map(String::from),
        }
    }

    #[test]
    fn answers_the_kept_chapters_of_the_default_file_sorted_by_start() {
        let state = test_state();
        seed_movie(&state, "m");
        store(
            &state.db,
            "m-f",
            &[
                probed(96_000, 2_760_000, None),
                probed(0, 96_000, Some("Opening")),
            ],
        )
        .unwrap();

        let chapters = for_item(&state.db, "m").unwrap().unwrap();

        assert_eq!(
            chapters.iter().map(|c| c.start_ms).collect::<Vec<_>>(),
            vec![0, 96_000]
        );
    }

    #[test]
    fn an_item_whose_file_is_gone_has_no_chapters_and_an_unknown_one_no_answer() {
        let state = test_state();
        seed_movie(&state, "m");
        state.sql("DELETE FROM files");

        let gone = for_item(&state.db, "m").unwrap();
        let unknown = for_item(&state.db, "nobody").unwrap();

        assert_eq!((gone, unknown), (Some(Vec::new()), None));
    }

    #[test]
    fn answers_none_for_a_file_probed_before_chapters_were_kept_without_probing_it() {
        let state = test_state();
        seed_movie(&state, "m");

        let chapters = for_item(&state.db, "m").unwrap();

        assert_eq!(chapters, Some(Vec::new()));
        assert_eq!(db::file_chapters(&state.db, "m-f").unwrap(), None);
    }

    #[test]
    fn keeps_the_chapters_of_every_file_probed_before_they_were_kept() {
        let state = test_state();
        seed_movie(&state, "m");
        state
            .db
            .execute("UPDATE files SET probed = 1 WHERE id = 'm-f'", [])
            .unwrap();

        read_the_files_probed_before(&state.db, false).unwrap();

        assert_eq!(
            db::file_chapters(&state.db, "m-f").unwrap(),
            Some(Vec::new())
        );
        assert!(db::files_without_chapters(&state.db).unwrap().is_empty());
    }

    #[test]
    fn answers_nothing_for_an_unknown_item() {
        let state = test_state();

        let chapters = for_item(&state.db, "ghost").unwrap();

        assert_eq!(chapters, None);
    }

    #[test]
    fn leaves_out_a_blank_chapter_title() {
        let state = test_state();
        seed_movie(&state, "m");

        let kept = store(
            &state.db,
            "m-f",
            &[
                probed(0, 60_000, Some("  ")),
                probed(60_000, 90_000, Some(" Credits ")),
            ],
        )
        .unwrap();

        assert_eq!(
            kept.into_iter().map(|c| c.title).collect::<Vec<_>>(),
            vec![None, Some("Credits".to_string())]
        );
    }
}
