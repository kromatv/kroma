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

impl Pick {
    fn len_s(&self) -> f32 {
        self.end_s - self.start_s
    }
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
    let floor = ((best as f32 * NEAR_BEST).ceil() as usize).max(rules.min_support);
    picks
        .into_iter()
        .filter(|p| p.support >= floor)
        .max_by(|x, y| x.len_s().total_cmp(&y.len_s()))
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
mod tests;
