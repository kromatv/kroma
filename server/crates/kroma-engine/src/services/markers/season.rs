//! A season's shared segment, episode by episode: every pair of episodes is
//! aligned once, and an episode keeps the segment the most of its siblings
//! agree on, within the bounds a title sequence or a credits roll can have.

use super::align::{Run, shared_runs};

const AGREE_S: f32 = 3.0;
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
    let mut usable: Vec<Candidate> = candidates
        .iter()
        .copied()
        .filter(|c| fits(c.span, rules))
        .collect();
    usable.sort_by(|x, y| x.span.0.total_cmp(&y.span.0));
    let picks: Vec<Pick> = clusters(&usable).iter().map(|c| summarize(c)).collect();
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

fn clusters(sorted: &[Candidate]) -> Vec<Vec<Candidate>> {
    let mut out: Vec<Vec<Candidate>> = Vec::new();
    for c in sorted {
        match out.last_mut() {
            Some(group) if c.span.0 - group[0].span.0 <= AGREE_S => group.push(*c),
            _ => out.push(vec![*c]),
        }
    }
    out
}

fn summarize(group: &[Candidate]) -> Pick {
    let mut partners: Vec<usize> = group.iter().map(|c| c.partner).collect();
    partners.sort_unstable();
    partners.dedup();
    Pick {
        start_s: median(group.iter().map(|c| c.span.0)),
        end_s: median(group.iter().map(|c| c.span.1)),
        support: partners.len(),
    }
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
    fn a_lone_episode_has_no_sibling_to_agree_with() {
        let season = season_with_theme_after(&[80], 480);

        let picks = segments(&season, INTRO);

        assert_eq!(picks, vec![None]);
    }
}
