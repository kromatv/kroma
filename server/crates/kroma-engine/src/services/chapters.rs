//! The chapters of a title's default file, as the player's progress bar draws
//! them.

use std::path::Path;

use crate::db::{self, Pool};
use crate::infra::probe::{self, probe_file};
use crate::model::Chapter;

struct DefaultFile {
    id: String,
    path: Option<String>,
}

/// The chapters of the file `item_id` streams by default, sorted by start, or
/// `None` for an unknown item. Empty when the item has no file on disk. A file
/// probed before chapters were kept is probed again here, blocking the caller,
/// and what it names is kept.
pub fn for_item(pool: &Pool, ffprobe: bool, item_id: &str) -> anyhow::Result<Option<Vec<Chapter>>> {
    let Some(item) = db::get_item(pool, item_id)? else {
        return Ok(None);
    };
    let Some(id) = item.default_file_id else {
        return Ok(Some(Vec::new()));
    };
    let file = DefaultFile {
        id,
        path: item.abs_path,
    };
    let mut chapters = match db::file_chapters(pool, &file.id)? {
        Some(kept) => kept,
        None => probe_again(pool, &file, ffprobe)?,
    };
    chapters.sort_by_key(|chapter| chapter.start_ms);
    Ok(Some(chapters))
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

fn probe_again(pool: &Pool, file: &DefaultFile, ffprobe: bool) -> anyhow::Result<Vec<Chapter>> {
    let probed = file
        .path
        .as_deref()
        .and_then(|path| probe_file(Path::new(path), ffprobe));
    match probed {
        Some(result) => store(pool, &file.id, &result.chapters),
        None => Ok(Vec::new()),
    }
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

        let chapters = for_item(&state.db, false, "m").unwrap().unwrap();

        assert_eq!(
            chapters.iter().map(|c| c.start_ms).collect::<Vec<_>>(),
            vec![0, 96_000]
        );
    }

    #[test]
    fn probes_again_a_file_probed_before_chapters_were_kept() {
        let state = test_state();
        seed_movie(&state, "m");

        let chapters = for_item(&state.db, false, "m").unwrap();

        assert_eq!(chapters, Some(Vec::new()));
        assert_eq!(
            db::file_chapters(&state.db, "m-f").unwrap(),
            Some(Vec::new())
        );
    }

    #[test]
    fn answers_nothing_for_an_unknown_item() {
        let state = test_state();

        let chapters = for_item(&state.db, false, "ghost").unwrap();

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
