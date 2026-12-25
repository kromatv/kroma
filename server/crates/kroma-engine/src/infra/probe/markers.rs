//! Derive intro / credits [`MarkerKind`] segments from embedded chapter titles.
//!
//! Many TV/anime releases ship chapters like "Intro", "Opening", "Ending",
//! "End Credits". We keyword-match the titles and keep at most one intro and
//! one credits range, with a light position sanity check (intro in the first
//! half, credits in the second) so a stray title can't mislabel. A recap is
//! neither.

use super::Chapter;
use crate::model::MarkerKind;

/// Intro/credits ranges (kind, start_ms, end_ms) derived from `chapters`.
/// `duration_ms` (when known) gates the position sanity check.
pub fn markers_from_chapters(
    chapters: &[Chapter],
    duration_ms: Option<u64>,
) -> Vec<(MarkerKind, u64, u64)> {
    let first = |wanted| {
        chapters.iter().find(|c| {
            c.title.as_deref().and_then(classify) == Some(wanted)
                && plausible(wanted, c.start_ms, duration_ms)
        })
    };
    [MarkerKind::Intro, MarkerKind::Credits]
        .into_iter()
        .filter_map(|kind| first(kind).map(|c| (kind, c.start_ms, c.end_ms)))
        .collect()
}

const LAST_CHAPTER_REGION_PERCENT: u64 = 85;
const MIN_CREDITS_CHAPTER_MS: u64 = 120_000;
const MAX_CREDITS_CHAPTER_MS: u64 = 1_200_000;

/// The credits of a film whose chapters carry no telling title: studios cut a
/// chapter at the credits, so a last chapter of two to twenty minutes that
/// opens in the final 15% of the runtime is taken as them. Wants at least three
/// chapters, so a file merely split in two is not read as a layout.
pub fn credits_from_last_chapter(chapters: &[Chapter], duration_ms: u64) -> Option<(u64, u64)> {
    if chapters.len() < 3 {
        return None;
    }
    let last = chapters.iter().max_by_key(|c| c.start_ms)?;
    if last.start_ms < duration_ms * LAST_CHAPTER_REGION_PERCENT / 100 {
        return None;
    }
    let len = duration_ms.saturating_sub(last.start_ms);
    (MIN_CREDITS_CHAPTER_MS..=MAX_CREDITS_CHAPTER_MS)
        .contains(&len)
        .then_some((last.start_ms, duration_ms))
}

const RECAP: &[&str] = &["recap", "previously", "précédemment", "résumé"];
const INTRO: &[&str] = &[
    "intro",
    "opening",
    "main title",
    "title sequence",
    "générique d'ouverture",
    "générique début",
];
const CREDITS: &[&str] = &[
    "credit",
    "ending",
    "end title",
    "outro",
    "closing",
    "générique de fin",
    "générique fin",
];

// Intro is checked first so "opening credits" counts as the opening, not the
// end credits.
fn classify(title: &str) -> Option<MarkerKind> {
    let t = title.trim().to_lowercase();
    if RECAP.iter().any(|k| t.contains(k)) {
        return None;
    }
    if INTRO.iter().any(|k| t.contains(k)) || t == "op" {
        return Some(MarkerKind::Intro);
    }
    if CREDITS.iter().any(|k| t.contains(k)) || t == "ed" {
        return Some(MarkerKind::Credits);
    }
    None
}

// With a known duration, an intro should sit in the first half and credits in
// the second. Without a duration we trust the title.
fn plausible(kind: MarkerKind, start_ms: u64, duration_ms: Option<u64>) -> bool {
    match (duration_ms, kind) {
        (None | Some(0), _) => true,
        // Intro in the first half (or first 6 min, whichever is larger).
        (Some(duration), MarkerKind::Intro) => start_ms <= (duration / 2).max(360_000),
        // Credits in the last 40%.
        (Some(duration), MarkerKind::Credits) => start_ms >= duration * 6 / 10,
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn chap(start_s: u64, end_s: u64, title: &str) -> Chapter {
        Chapter {
            start_ms: start_s * 1000,
            end_ms: end_s * 1000,
            title: Some(title.into()),
        }
    }

    #[test]
    fn classifies_intro_and_credits() {
        // 24-minute episode (1_440_000 ms).
        let chapters = vec![
            chap(0, 90, "Intro"),
            chap(90, 1300, "Episode"),
            chap(1300, 1440, "End Credits"),
        ];
        let m = markers_from_chapters(&chapters, Some(1_440_000));
        assert_eq!(m.len(), 2);
        assert_eq!(m[0], (MarkerKind::Intro, 0, 90_000));
        assert_eq!(m[1], (MarkerKind::Credits, 1_300_000, 1_440_000));
    }

    #[test]
    fn opening_credits_is_intro_not_credits() {
        let m = markers_from_chapters(&[chap(0, 80, "Opening Credits")], Some(1_400_000));
        assert_eq!(m, vec![(MarkerKind::Intro, 0, 80_000)]);
    }

    #[test]
    fn ignores_misplaced_titles() {
        // A "Credits" chapter at minute 1 is rejected by the position check.
        let m = markers_from_chapters(&[chap(60, 120, "Credits")], Some(1_400_000));
        assert!(m.is_empty());
    }

    #[test]
    fn a_file_of_unknown_length_is_taken_at_the_word_of_its_titles() {
        let chapters = [chap(4_000, 4_060, "Intro"), chap(0, 60, "Credits")];

        for unknown in [None, Some(0)] {
            assert_eq!(markers_from_chapters(&chapters, unknown).len(), 2);
        }
    }

    #[test]
    fn an_intro_opens_in_the_first_half_and_credits_in_the_last_two_fifths() {
        let found = |start_s, title, minutes: u64| {
            markers_from_chapters(&[chap(start_s, 9_000, title)], Some(minutes * 60_000)).len()
        };

        assert_eq!(
            [(1_200, 40), (1_201, 40), (360, 10), (361, 10)]
                .map(|(at, long)| found(at, "Intro", long)),
            [1, 0, 1, 0]
        );
        assert_eq!([1_439, 1_440].map(|at| found(at, "Credits", 40)), [0, 1]);
    }

    #[test]
    fn the_last_chapter_counts_from_the_last_fifteen_percent_of_an_hour() {
        let hour = 3_600_000;
        let opening_at = |last_s| {
            [
                chap(0, 600, "1"),
                chap(600, last_s, "2"),
                chap(last_s, 3_600, "3"),
            ]
        };

        assert_eq!(credits_from_last_chapter(&opening_at(3_059), hour), None);
        assert_eq!(
            credits_from_last_chapter(&opening_at(3_060), hour),
            Some((3_060_000, hour))
        );
        assert_eq!(credits_from_last_chapter(&opening_at(3_060), 0), None);
    }

    #[test]
    fn a_recap_is_never_the_intro_and_the_opening_after_it_is() {
        let chapters = vec![
            chap(0, 18, "Studio Logo"),
            chap(18, 75, "Previously On"),
            chap(75, 199, "Chapter 2"),
            chap(199, 240, "Opening Credits"),
        ];

        let m = markers_from_chapters(&chapters, Some(2_700_000));

        assert_eq!(m, vec![(MarkerKind::Intro, 199_000, 240_000)]);
    }

    #[test]
    fn a_recap_alone_is_no_marker_in_any_language() {
        let titles = ["Recap", "Précédemment", "Résumé", "Previously on Silo"];

        let found: Vec<_> = titles
            .iter()
            .map(|t| markers_from_chapters(&[chap(0, 60, t)], Some(2_700_000)))
            .collect();

        assert!(found.iter().all(Vec::is_empty), "{found:?}");
    }

    #[test]
    fn the_last_chapter_of_a_film_is_its_credits_when_it_opens_late_and_runs_minutes() {
        let film = 7_200_000;
        let chapters: Vec<Chapter> = (0..12)
            .map(|i| chap(i * 600, (i + 1) * 600, &format!("Chapter {}", i + 1)))
            .collect();

        assert_eq!(
            credits_from_last_chapter(&chapters, film),
            Some((6_600_000, film))
        );
    }

    #[test]
    fn a_last_chapter_that_opens_too_early_or_is_too_short_is_not_the_credits() {
        let film = 7_200_000;
        let early = vec![
            chap(0, 3000, "1"),
            chap(3000, 5000, "2"),
            chap(5000, 7200, "3"),
        ];
        let short = vec![
            chap(0, 3000, "1"),
            chap(3000, 7140, "2"),
            chap(7140, 7200, "3"),
        ];
        let split = vec![chap(0, 6600, "1"), chap(6600, 7200, "2")];

        assert_eq!(credits_from_last_chapter(&early, film), None);
        assert_eq!(credits_from_last_chapter(&short, film), None);
        assert_eq!(credits_from_last_chapter(&split, film), None);
    }

    #[test]
    fn untitled_or_unknown_chapters_skipped() {
        let chapters = vec![
            Chapter {
                start_ms: 0,
                end_ms: 1000,
                title: None,
            },
            chap(0, 60, "Chapter 1"),
        ];
        assert!(markers_from_chapters(&chapters, Some(600_000)).is_empty());
    }
}
