//! What every contest between something learnt and what is written by hand
//! shares: who takes part, what teaches and what judges, and who wins.

use super::super::replay::Target;
use super::Score;

/// How many choices or homes what is written by hand counts for.
pub(super) const HOLDS: [f64; 3] = [8.0, 32.0, 128.0];
const TAUGHT_FIRST: usize = 4;
const LESSONS: usize = 8;
const ENOUGH: usize = 30;
const MOST: usize = 600;
const SURE: f64 = 2.0;

/// What a target does in a contest: whether a lesson starts with it, and
/// whether what was learnt before it is judged on it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(super) struct Round {
    pub starts: bool,
    pub judges: bool,
}

/// `targets` with their part in a contest, no more than the last 600. The
/// first quarter only teaches, and eight lessons share the rest.
pub(super) fn rounds(targets: &[Target]) -> impl Iterator<Item = (&Target, Round)> {
    let targets = &targets[targets.len().saturating_sub(MOST)..];
    let first = targets.len().div_ceil(TAUGHT_FIRST);
    let every = (targets.len() - first).div_ceil(LESSONS).max(1);
    targets.iter().enumerate().map(move |(turn, target)| {
        let judges = turn >= first;
        let starts = judges && (turn - first).is_multiple_of(every);
        (target, Round { starts, judges })
    })
}

/// The contender that did better than `home` for sure: over 30 targets or
/// more, with at least as many of them well placed, and all of them higher by
/// twice what chance would.
pub(super) fn best<'s, C>(home: &Score, scores: impl Iterator<Item = (&'s Score, C)>) -> Option<C> {
    let (score, best) = scores
        .filter(|(score, _)| score.hits >= home.hits)
        .max_by(|(a, _), (b, _)| a.lead(home).0.total_cmp(&b.lead(home).0))?;
    let (higher, chance) = score.lead(home);
    (home.replays >= ENOUGH && higher > SURE * chance).then_some(best)
}

pub(super) fn name(hold: f64, each: bool) -> String {
    let whom = if each { "each viewer" } else { "the household" };
    format!("learnt for {whom}, held as firmly as {hold} choices")
}
