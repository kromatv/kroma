//! Where two Chromaprint fingerprints carry the same audio. Every offset at
//! which their items line up is a candidate, not only the strongest one, so a
//! title sequence that follows a cold open of a different length in each
//! episode is found beside the logo sting both share at 0:00.

use std::collections::HashMap;
use std::ops::{Range, RangeInclusive};

const HASH_BITS: u32 = 12;
const PEAKS: usize = 6;
const PEAK_SPREAD: usize = 16;
const MIN_VOTES: u32 = 6;
const SMOOTH: usize = 9;
const MAX_BIT_ERRORS: u32 = 10;
const MAX_GAP: usize = 28;
const MIN_VARIETY: f32 = 0.5;
const PIECE_ITEMS: usize = 24;
const STITCH_GAP: isize = 24;
const STITCH_SKEW: isize = 120;
const STITCH_OVERLAP: isize = 8;
const SAME_SHIFT: isize = 2;
const BRIDGE_SHIFT: isize = 60;
const BRIDGE_HOLE: usize = 485;

/// One stretch the two fingerprints share, in item indices of each.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Run {
    pub a: Range<usize>,
    pub b: Range<usize>,
}

/// Every stretch of at least `min_items` items that `a` and `b` share, at any
/// alignment. A stretch one window plays with a few seconds more in its middle,
/// as a title sequence cut to a different length, or with a few seconds of
/// other sound over it, is one stretch. Silence and held notes repeat one item
/// value and are never a match, however well they line up.
pub fn shared_runs(a: &[u32], b: &[u32], min_items: usize) -> Vec<Run> {
    let prints = Prints { a, b };
    bridged(prints, stitched(pieces(a, b, min_items.min(PIECE_ITEMS))))
        .into_iter()
        .filter(|r| r.a.len() >= min_items)
        .collect()
}

fn pieces(a: &[u32], b: &[u32], min_items: usize) -> Vec<Run> {
    let mut runs: Vec<Run> = Vec::new();
    for shift in peak_shifts(a, b) {
        for run in runs_at(a, b, shift)
            .into_iter()
            .filter(|r| r.a.len() >= min_items)
        {
            if !runs
                .iter()
                .any(|kept| overlaps(&kept.a, &run.a) && overlaps(&kept.b, &run.b))
            {
                runs.push(run);
            }
        }
    }
    runs
}

fn stitched(mut runs: Vec<Run>) -> Vec<Run> {
    runs.sort_by_key(|r| r.a.start);
    let mut out: Vec<Run> = Vec::new();
    for run in runs {
        match out.last_mut() {
            Some(last) if continues(last, &run) => {
                last.a.end = last.a.end.max(run.a.end);
                last.b.end = last.b.end.max(run.b.end);
            }
            _ => out.push(run),
        }
    }
    out
}

fn continues(before: &Run, after: &Run) -> bool {
    let gap_a = after.a.start as isize - before.a.end as isize;
    let gap_b = after.b.start as isize - before.b.end as isize;
    let one_side_runs_on = gap_a.min(gap_b) <= STITCH_GAP;
    let same_alignment = (gap_a - gap_b).abs() <= SAME_SHIFT;
    gap_a.min(gap_b) >= -STITCH_OVERLAP
        && gap_a.max(gap_b) <= STITCH_SKEW
        && (one_side_runs_on || same_alignment)
}

#[derive(Clone, Copy)]
struct Prints<'p> {
    a: &'p [u32],
    b: &'p [u32],
}

fn bridged(prints: Prints, mut runs: Vec<Run>) -> Vec<Run> {
    let mut i = 0;
    while i < runs.len() {
        match (i + 1..runs.len()).find(|&j| bridges(prints, &runs[i], &runs[j])) {
            Some(j) => {
                let after = runs.remove(j);
                runs[i].a.end = after.a.end;
                runs[i].b.end = after.b.end;
            }
            None => i += 1,
        }
    }
    runs
}

fn bridges(prints: Prints, before: &Run, after: &Run) -> bool {
    let (from, to) = (shift_of(before), shift_of(after));
    let hole = before.a.end..after.a.start;
    after.b.start > before.b.end
        && (from - to).abs() <= BRIDGE_SHIFT
        && (1..=BRIDGE_HOLE).contains(&hole.len())
        && covered(
            &hole,
            &hole_pieces(prints, &hole, from.min(to)..=from.max(to)),
        )
}

fn shift_of(run: &Run) -> isize {
    run.a.start as isize - run.b.start as isize
}

fn hole_pieces(
    prints: Prints,
    hole: &Range<usize>,
    shifts: RangeInclusive<isize>,
) -> Vec<Range<usize>> {
    let spread = PEAK_SPREAD as isize;
    let mut found: Vec<Range<usize>> = (shifts.start() - spread..=shifts.end() + spread)
        .flat_map(|shift| runs_at(prints.a, prints.b, shift))
        .map(|r| r.a.start.max(hole.start)..r.a.end.min(hole.end))
        .filter(|r| r.end >= r.start + PIECE_ITEMS)
        .collect();
    found.sort_by_key(|r| r.start);
    found
}

fn covered(hole: &Range<usize>, pieces: &[Range<usize>]) -> bool {
    let reach_gap = STITCH_GAP as usize;
    let mut reach = hole.start;
    for piece in pieces {
        if piece.start > reach + reach_gap {
            return false;
        }
        reach = reach.max(piece.end);
    }
    reach + reach_gap >= hole.end
}

fn overlaps(x: &Range<usize>, y: &Range<usize>) -> bool {
    x.start < y.end && y.start < x.end
}

fn peak_shifts(a: &[u32], b: &[u32]) -> Vec<isize> {
    let votes = offset_votes(a, b);
    let mut order: Vec<usize> = (0..votes.len())
        .filter(|&i| votes[i] >= MIN_VOTES)
        .collect();
    order.sort_unstable_by_key(|&i| std::cmp::Reverse(votes[i]));
    let mut peaks: Vec<usize> = Vec::new();
    for i in order {
        if peaks.len() == PEAKS {
            break;
        }
        if peaks.iter().all(|&p| p.abs_diff(i) > PEAK_SPREAD) {
            peaks.push(i);
        }
    }
    peaks
        .into_iter()
        .map(|i| i as isize - b.len() as isize)
        .collect()
}

fn offset_votes(a: &[u32], b: &[u32]) -> Vec<u32> {
    let mut at: HashMap<u32, Vec<usize>> = HashMap::new();
    for (j, &item) in b.iter().enumerate().filter(|&(j, _)| varies(b, j)) {
        at.entry(item >> (32 - HASH_BITS)).or_default().push(j);
    }
    let mut votes = vec![0u32; a.len() + b.len()];
    for (i, &item) in a.iter().enumerate().filter(|&(i, _)| varies(a, i)) {
        for &j in at.get(&(item >> (32 - HASH_BITS))).into_iter().flatten() {
            votes[i + b.len() - j] += 1;
        }
    }
    votes
}

fn varies(items: &[u32], i: usize) -> bool {
    i == 0 || items[i] != items[i - 1]
}

fn runs_at(a: &[u32], b: &[u32], shift: isize) -> Vec<Run> {
    let first = shift.max(0) as usize;
    let last = a.len().min((b.len() as isize + shift).max(0) as usize);
    if last <= first {
        return Vec::new();
    }
    let errors: Vec<u32> = (first..last)
        .map(|i| (a[i] ^ b[(i as isize - shift) as usize]).count_ones())
        .collect();
    good_stretches(&errors)
        .into_iter()
        .map(|r| (r.start + first)..(r.end + first))
        .filter(|r| variety(&a[r.clone()]) >= MIN_VARIETY)
        .map(|r| Run {
            b: (r.start as isize - shift) as usize..(r.end as isize - shift) as usize,
            a: r,
        })
        .collect()
}

fn good_stretches(errors: &[u32]) -> Vec<Range<usize>> {
    let good = smoothed_below(errors);
    let mut out: Vec<Range<usize>> = Vec::new();
    for (i, _) in good.iter().enumerate().filter(|&(_, &g)| g) {
        match out.last_mut() {
            Some(last) if i - last.end <= MAX_GAP => last.end = i + 1,
            _ => out.push(i..i + 1),
        }
    }
    out
}

fn smoothed_below(errors: &[u32]) -> Vec<bool> {
    let half = SMOOTH / 2;
    let mut prefix = vec![0u32; errors.len() + 1];
    for (i, e) in errors.iter().enumerate() {
        prefix[i + 1] = prefix[i] + e;
    }
    (0..errors.len())
        .map(|i| {
            let lo = i.saturating_sub(half);
            let hi = (i + half + 1).min(errors.len());
            (prefix[hi] - prefix[lo]) <= MAX_BIT_ERRORS * (hi - lo) as u32
        })
        .collect()
}

fn variety(items: &[u32]) -> f32 {
    let changes = (1..items.len())
        .filter(|&i| items[i] != items[i - 1])
        .count();
    changes as f32 / items.len().max(1) as f32
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::markers::test_support::{print, spliced};

    #[test]
    fn a_segment_two_windows_share_is_found_at_its_place_in_each() {
        let theme = print(400, 7);
        let a = spliced(&[&print(100, 1), &theme, &print(200, 2)]);
        let b = spliced(&[&print(40, 3), &theme, &print(260, 4)]);

        let runs = shared_runs(&a, &b, 120);

        assert_eq!(runs.len(), 1);
        assert!(runs[0].a.start.abs_diff(100) <= 2, "{runs:?}");
        assert!(runs[0].b.start.abs_diff(40) <= 2, "{runs:?}");
        assert!(runs[0].a.len().abs_diff(400) <= 4, "{runs:?}");
    }

    #[test]
    fn a_sting_at_the_start_does_not_hide_a_theme_after_a_cold_open() {
        let sting = print(160, 7);
        let theme = print(400, 8);
        let a = spliced(&[&sting, &print(300, 1), &theme]);
        let b = spliced(&[&sting, &print(900, 2), &theme]);

        let runs = shared_runs(&a, &b, 120);

        let starts: Vec<(usize, usize)> = runs.iter().map(|r| (r.a.start, r.b.start)).collect();
        assert_eq!(runs.len(), 2, "{starts:?}");
        assert!(starts.iter().any(|&(x, y)| x <= 2 && y <= 2), "{starts:?}");
        assert!(
            starts
                .iter()
                .any(|&(x, y)| x.abs_diff(460) <= 2 && y.abs_diff(1060) <= 2),
            "{starts:?}"
        );
    }

    #[test]
    fn a_title_sequence_cut_longer_in_one_episode_is_one_stretch() {
        let (opening, rest) = (print(144, 7), print(640, 8));
        let a = spliced(&[&print(100, 1), &opening, &rest, &print(200, 2)]);
        let b = spliced(&[
            &print(40, 3),
            &opening,
            &print(56, 9),
            &rest,
            &print(260, 4),
        ]);

        let runs = shared_runs(&a, &b, 120);

        assert_eq!(runs.len(), 1, "{runs:?}");
        assert!(runs[0].a.start.abs_diff(100) <= 2, "{runs:?}");
        assert!(runs[0].a.end.abs_diff(884) <= 4, "{runs:?}");
        assert!(runs[0].b.end.abs_diff(880) <= 4, "{runs:?}");
    }

    #[test]
    fn a_title_sequence_with_other_sound_over_its_middle_is_one_stretch() {
        let (opening, over, rest) = (print(200, 7), print(64, 5), print(400, 8));
        let a = spliced(&[&print(100, 1), &opening, &over, &rest, &print(200, 2)]);
        let b = spliced(&[
            &print(40, 3),
            &opening,
            &print(64, 6),
            &rest,
            &print(260, 4),
        ]);

        let runs = shared_runs(&a, &b, 120);

        assert_eq!(runs.len(), 1, "{runs:?}");
        assert!(runs[0].a.end.abs_diff(764) <= 4, "{runs:?}");
    }

    #[test]
    fn a_title_sequence_that_drifts_a_second_at_a_time_is_one_stretch() {
        let parts = [print(300, 7), print(200, 8), print(120, 9), print(300, 10)];
        let a = spliced(&[
            &print(100, 1),
            &parts[0],
            &parts[1],
            &parts[2],
            &parts[3],
            &print(200, 2),
        ]);
        let b = spliced(&[
            &print(40, 3),
            &parts[0],
            &print(10, 4),
            &parts[1],
            &print(16, 5),
            &parts[2],
            &print(10, 6),
            &parts[3],
            &print(200, 11),
        ]);

        let runs = shared_runs(&a, &b, 120);

        assert_eq!(runs.len(), 1, "{runs:?}");
        assert!(runs[0].a.start.abs_diff(100) <= 2, "{runs:?}");
        assert!(runs[0].a.end.abs_diff(1020) <= 4, "{runs:?}");
        assert!(runs[0].b.end.abs_diff(996) <= 4, "{runs:?}");
    }

    #[test]
    fn two_shared_stretches_a_scene_apart_stay_two() {
        let (sting, theme) = (print(160, 7), print(400, 8));
        let a = spliced(&[&sting, &print(240, 1), &theme]);
        let b = spliced(&[&sting, &print(200, 2), &theme]);

        let runs = shared_runs(&a, &b, 120);

        assert_eq!(runs.len(), 2, "{runs:?}");
    }

    #[test]
    fn a_copy_with_a_few_bits_flipped_on_every_item_still_matches() {
        let theme = print(400, 7);
        let worn: Vec<u32> = theme.iter().map(|v| v ^ 0b1010_0001).collect();
        let a = spliced(&[&print(100, 1), &theme]);
        let b = spliced(&[&print(60, 2), &worn]);

        let runs = shared_runs(&a, &b, 120);

        assert_eq!(runs.len(), 1, "{runs:?}");
    }

    #[test]
    fn a_copy_with_half_its_bits_flipped_is_not_the_same_audio() {
        let theme = print(400, 7);
        let other: Vec<u32> = theme.iter().map(|v| v ^ 0x0F0F_0F0F).collect();

        let runs = shared_runs(&theme, &other, 120);

        assert!(runs.is_empty(), "{runs:?}");
    }

    #[test]
    fn unrelated_windows_share_nothing() {
        let runs = shared_runs(&print(800, 1), &print(800, 2), 60);

        assert!(runs.is_empty(), "{runs:?}");
    }

    #[test]
    fn silence_that_lines_up_perfectly_is_never_a_match() {
        let silence = vec![0x5555_5555u32; 600];
        let a = spliced(&[&print(100, 1), &silence]);
        let b = spliced(&[&print(100, 2), &silence]);

        let runs = shared_runs(&a, &b, 60);

        assert!(runs.is_empty(), "{runs:?}");
    }

    #[test]
    fn a_shared_stretch_shorter_than_asked_for_is_left_out() {
        let theme = print(100, 7);
        let a = spliced(&[&print(100, 1), &theme, &print(100, 2)]);
        let b = spliced(&[&print(50, 3), &theme, &print(100, 4)]);

        let runs = shared_runs(&a, &b, 150);

        assert!(runs.is_empty(), "{runs:?}");
    }

    #[test]
    fn an_empty_window_shares_nothing_with_anything() {
        let runs = (
            shared_runs(&[], &print(300, 1), 10),
            shared_runs(&[], &[], 10),
        );

        assert!(runs.0.is_empty() && runs.1.is_empty());
    }
}
