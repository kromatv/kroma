//! A season's shared segment, episode by episode: every pair of episodes is
//! aligned once, and an episode keeps the segment the most of its siblings
//! agree on, within the bounds a title sequence or a credits roll can have.

use super::align::{Run, shared_runs};

const SAME_SEGMENT: f32 = 0.5;
const NEAR_BEST: f32 = 0.8;

/// What a segment of one kind may look like, in seconds of its window, and how
/// many siblings must share it.
#[derive(Debug, Clone, Copy)]
pub struct Rules {
    pub min_len_s: f32,
    pub max_len_s: f32,
    /// The latest point of the window a segment may start at.
    pub latest_start_s: f32,
    pub min_support: usize,
}

/// The shared segment chosen for one episode, in seconds of its own window.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Pick {
    pub start_s: f32,
    pub end_s: f32,
    pub support: usize,
}

/// For each fingerprint of `windows`, the segment its siblings share with it
/// under `rules`, or `None`. `item_s` is the length of one fingerprint item.
pub fn shared_segments(windows: &[&[u32]], item_s: f32, rules: Rules) -> Vec<Option<Pick>> {
    let n = windows.len();
    let min_items = (rules.min_len_s / item_s).ceil() as usize;
    let mut found: Vec<Vec<Candidate>> = vec![Vec::new(); n];
    let pairs = (0..n).flat_map(|i| (i + 1..n).map(move |j| (i, j)));
    for (i, j) in pairs {
        for run in shared_runs(windows[i], windows[j], min_items) {
            let (a, b) = spans(&run, item_s);
            found[i].push(Candidate {
                span: a,
                partner: j,
            });
            found[j].push(Candidate {
                span: b,
                partner: i,
            });
        }
    }
    found.iter().map(|c| choose(c, rules)).collect()
}

#[derive(Debug, Clone, Copy)]
struct Candidate {
    span: (f32, f32),
    partner: usize,
}

fn spans(run: &Run, item_s: f32) -> ((f32, f32), (f32, f32)) {
    let seconds = |r: &std::ops::Range<usize>| (r.start as f32 * item_s, r.end as f32 * item_s);
    (seconds(&run.a), seconds(&run.b))
}

fn choose(candidates: &[Candidate], rules: Rules) -> Option<Pick> {
    let usable: Vec<Candidate> = candidates
        .iter()
        .copied()
        .filter(|c| fits(c.span, rules))
        .collect();
    let picks: Vec<Pick> = usable.iter().map(|c| summarize(c, &usable)).collect();
    let best = picks.iter().map(|p| p.support).max()?;
    let floor = ((best as f32 * NEAR_BEST).ceil() as usize).max(rules.min_support.max(1));
    picks
        .into_iter()
        .filter(|p| p.support >= floor)
        .max_by(|x, y| (x.end_s - x.start_s).total_cmp(&(y.end_s - y.start_s)))
}

fn fits((start, end): (f32, f32), rules: Rules) -> bool {
    let len = end - start;
    start <= rules.latest_start_s && len >= rules.min_len_s && len <= rules.max_len_s
}

fn summarize(around: &Candidate, all: &[Candidate]) -> Pick {
    let group: Vec<&Candidate> = all
        .iter()
        .filter(|c| same_segment(around.span, c.span))
        .collect();
    let mut partners: Vec<usize> = group.iter().map(|c| c.partner).collect();
    partners.sort_unstable();
    partners.dedup();
    Pick {
        start_s: median(group.iter().map(|c| c.span.0)),
        end_s: median(group.iter().map(|c| c.span.1)),
        support: partners.len(),
    }
}

fn same_segment(x: (f32, f32), y: (f32, f32)) -> bool {
    let shared = x.1.min(y.1) - x.0.max(y.0);
    let spanned = x.1.max(y.1) - x.0.min(y.0);
    shared > 0.0 && shared >= SAME_SEGMENT * spanned
}

fn median(values: impl Iterator<Item = f32>) -> f32 {
    let mut v: Vec<f32> = values.collect();
    v.sort_by(f32::total_cmp);
    v.get(v.len() / 2).copied().unwrap_or(0.0)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::markers::test_support::{print, spliced};

    const ITEM_S: f32 = 0.125;
    const INTRO: Rules = Rules {
        min_len_s: 15.0,
        max_len_s: 120.0,
        latest_start_s: 400.0,
        min_support: 1,
    };

    fn season_with_theme_after(cold_opens: &[usize], theme_items: usize) -> Vec<Vec<u32>> {
        let theme = print(theme_items, 99);
        cold_opens
            .iter()
            .enumerate()
            .map(|(n, &cold)| {
                spliced(&[&print(cold, n as u32), &theme, &print(600, 50 + n as u32)])
            })
            .collect()
    }

    fn segments(windows: &[Vec<u32>], rules: Rules) -> Vec<Option<Pick>> {
        let refs: Vec<&[u32]> = windows.iter().map(Vec::as_slice).collect();
        shared_segments(&refs, ITEM_S, rules)
    }

    #[test]
    fn each_episode_gets_the_theme_at_its_own_place() {
        let season = season_with_theme_after(&[80, 240, 400, 560], 480);

        let picks = segments(&season, INTRO);

        let starts: Vec<f32> = picks.iter().map(|p| p.unwrap().start_s).collect();
        for (got, cold) in starts.iter().zip([80, 240, 400, 560]) {
            assert!((got - cold as f32 * ITEM_S).abs() <= 0.5, "{starts:?}");
        }
        assert!(picks.iter().all(|p| p.unwrap().support == 3), "{picks:?}");
    }

    #[test]
    fn a_segment_fewer_siblings_share_than_required_is_no_marker() {
        let season = season_with_theme_after(&[80, 240], 480);

        let picks = segments(
            &season,
            Rules {
                min_support: 2,
                ..INTRO
            },
        );

        assert_eq!(picks, vec![None, None]);
    }

    #[test]
    fn a_segment_longer_than_a_title_sequence_can_be_is_no_intro() {
        let season = season_with_theme_after(&[80, 240, 400], 1200);

        let picks = segments(&season, INTRO);

        assert_eq!(picks, vec![None, None, None]);
    }

    #[test]
    fn a_segment_starting_past_the_latest_start_is_no_intro() {
        let season = season_with_theme_after(&[80, 240, 400], 480);

        let picks = segments(
            &season,
            Rules {
                latest_start_s: 20.0,
                ..INTRO
            },
        );

        let found: Vec<bool> = picks.iter().map(Option::is_some).collect();
        assert_eq!(found, vec![true, false, false]);
    }

    #[test]
    fn the_longer_of_two_segments_every_sibling_shares_wins() {
        let sting = print(160, 98);
        let theme = print(480, 99);
        let season: Vec<Vec<u32>> = [200usize, 330, 470]
            .iter()
            .enumerate()
            .map(|(n, &cold)| spliced(&[&sting, &print(cold, n as u32), &theme]))
            .collect();

        let picks = segments(&season, INTRO);

        assert!(
            (picks[0].unwrap().start_s - 360.0 * ITEM_S).abs() <= 0.5,
            "{picks:?}"
        );
        assert!(
            (picks[2].unwrap().start_s - 630.0 * ITEM_S).abs() <= 0.5,
            "{picks:?}"
        );
    }

    #[test]
    fn a_title_sequence_cut_to_two_lengths_is_found_whole_in_every_episode() {
        let (opening, extra, rest) = (print(144, 97), print(56, 96), print(640, 99));
        let season: Vec<Vec<u32>> = (0..9u32)
            .map(|n| {
                let cut: &[u32] = if n % 2 == 0 { &[] } else { &extra };
                spliced(&[&print(40, n), &opening, cut, &rest, &print(400, 50 + n)])
            })
            .collect();

        let picks = segments(&season, INTRO);

        for (n, pick) in picks.iter().enumerate() {
            let pick = pick.unwrap();
            let whole = if n % 2 == 0 { 784.0 } else { 840.0 } * ITEM_S;
            assert!((pick.start_s - 40.0 * ITEM_S).abs() <= 0.5, "{n}: {pick:?}");
            assert!(
                (pick.end_s - pick.start_s - whole).abs() <= 1.0,
                "{n}: {pick:?}"
            );
        }
    }

    fn heard(partner: usize, span: (f32, f32)) -> Candidate {
        Candidate { span, partner }
    }

    #[test]
    fn a_theme_whose_start_each_sibling_hears_a_little_differently_beats_the_logo() {
        let logo = (1..10).map(|p| heard(p, (0.0, 18.0)));
        let theme = (1..10).map(|p| heard(p, (220.0 + p as f32 * 0.75, 281.0)));
        let candidates: Vec<Candidate> = logo.chain(theme).collect();

        let pick = choose(&candidates, INTRO).unwrap();

        assert!((pick.start_s - 223.75).abs() <= 0.8, "{pick:?}");
        assert_eq!(pick.support, 9, "{pick:?}");
    }

    #[test]
    fn a_lone_episode_has_no_sibling_to_agree_with() {
        let season = season_with_theme_after(&[80], 480);

        let picks = segments(&season, INTRO);

        assert_eq!(picks, vec![None]);
    }
}
