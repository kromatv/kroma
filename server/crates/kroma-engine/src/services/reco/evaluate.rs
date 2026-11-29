//! The backtest: every title a viewer went on to finish, ranked from what they
//! had done before it, with the home's weights and with each variant beside them.

use std::collections::HashSet;

use crate::db::ViewingEvent;
use crate::services::sections::VectorCache;

use super::catalog::{Catalog, Title};
use super::rank::{self, rank, shared_genres, spread, Scored, Signals, Weights};
use super::replay::{self, Target};
use super::taste::Taste;
use super::VECTOR_SEEDS;

const ROW: usize = 20;
const DAY: i64 = 86_400;

/// One set of weights a replay ranks with.
#[derive(Debug, Clone, Copy)]
pub struct Variant {
    pub name: &'static str,
    pub weights: Weights,
}

/// The home's weights first, then the home without one signal at a time.
pub const VARIANTS: [Variant; 7] = [
    Variant { name: "home", weights: Weights::HOME },
    Variant { name: "without the rating", weights: Weights { quality: 0.0, ..Weights::HOME } },
    Variant { name: "without freshness", weights: Weights { fresh: 0.0, ..Weights::HOME } },
    Variant { name: "without the household", weights: Weights { social: 0.0, ..Weights::HOME } },
    Variant { name: "without embeddings", weights: Weights { vector: 0.0, ..Weights::HOME } },
    Variant { name: "without the daily sway", weights: Weights { sway: 0.0, ..Weights::HOME } },
    Variant {
        name: "taste alone",
        weights: Weights {
            taste: 1.0,
            quality: 0.0,
            vector: 0.0,
            social: 0.0,
            fresh: 0.0,
            saved: 0.0,
            sway: 0.0,
        },
    },
];

/// How one variant did over every replayed title.
#[derive(Debug, Default)]
pub struct Score {
    pub replays: usize,
    pub hits: usize,
    reciprocal: f64,
    shown: HashSet<String>,
    variety: f64,
    rows: usize,
}

impl Score {
    fn record(&mut self, ranked: &[Scored], target: &str) {
        let Some(place) = ranked.iter().position(|s| s.title.facts.id == target) else {
            return;
        };
        let row = spread(ranked, ROW);
        self.replays += 1;
        self.reciprocal += 1.0 / (place + 1) as f64;
        self.hits += usize::from(row.iter().any(|t| t.facts.id == target));
        self.shown.extend(row.iter().map(|t| t.facts.id.clone()));
        if let Some(variety) = variety(&row) {
            self.variety += variety;
            self.rows += 1;
        }
    }

    /// The share of replayed titles the For You row would have shown, on 0..1.
    pub fn hit_rate(&self) -> f64 {
        ratio(self.hits as f64, self.replays)
    }

    /// The mean of one over each replayed title's place in the whole ranking.
    pub fn reciprocal_rank(&self) -> f64 {
        ratio(self.reciprocal, self.replays)
    }

    /// How far apart the titles of a row sit, on 0..1: one minus the share of
    /// genres two of them have in common, over every pair.
    pub fn variety(&self) -> f64 {
        ratio(self.variety, self.rows)
    }

    /// The share of a library of `size` titles that reached a row at least once.
    pub fn coverage(&self, size: usize) -> f64 {
        ratio(self.shown.len() as f64, size)
    }
}

fn ratio(part: f64, whole: usize) -> f64 {
    if whole == 0 {
        0.0
    } else {
        part / whole as f64
    }
}

fn variety(row: &[&Title]) -> Option<f64> {
    let pairs: Vec<f32> = row
        .iter()
        .enumerate()
        .flat_map(|(i, a)| row[i + 1..].iter().map(move |b| 1.0 - shared_genres(a, b)))
        .collect();
    (!pairs.is_empty()).then(|| pairs.iter().map(|d| f64::from(*d)).sum::<f64>() / pairs.len() as f64)
}

/// What a replay reads: the library, every viewer's dated events, and the
/// embeddings while a module provides them.
pub struct Replay<'a> {
    pub catalog: &'a Catalog,
    pub events: &'a [ViewingEvent],
    pub vectors: &'a VectorCache,
}

/// Every variant's score, and what they were measured over.
#[derive(Debug)]
pub struct Report {
    pub viewers: usize,
    pub library: usize,
    pub scores: Vec<(Variant, Score)>,
}

impl Replay<'_> {
    /// Replays every target, calling `go_on` with how many are done and the
    /// total after each one. A `false` from it ends the replay there.
    pub fn run(&self, targets: &[Target], mut go_on: impl FnMut(usize, usize) -> bool) -> Report {
        let mut scores: Vec<(Variant, Score)> = VARIANTS.iter().map(|v| (*v, Score::default())).collect();
        for (done, target) in targets.iter().enumerate() {
            self.replay(target, &mut scores);
            if !go_on(done + 1, targets.len()) {
                break;
            }
        }
        let viewers: HashSet<&str> = targets.iter().map(|t| t.user_id.as_str()).collect();
        Report {
            viewers: viewers.len(),
            library: self.catalog.titles.len(),
            scores,
        }
    }

    fn replay(&self, target: &Target, scores: &mut [(Variant, Score)]) {
        let history = replay::history_before(self.events, &target.user_id, target.at);
        let taste = Taste::read(self.catalog, &history, target.at);
        let open: Vec<&Title> = self
            .catalog
            .titles
            .iter()
            .filter(|t| t.facts.added_at <= target.at && !taste.seen.contains(&t.facts.id))
            .collect();
        let seeds: Vec<String> = taste.liked.iter().take(VECTOR_SEEDS).map(|(id, _)| id.clone()).collect();
        let vectors = self.vectors.nearest_to_any(&seeds);
        let social = rank::cowatched(&replay::household_before(self.events, target.at), &target.user_id);
        let salt = rank::salt(&target.user_id, target.at.div_euclid(DAY));
        for (variant, score) in scores {
            let signals = Signals {
                taste: &taste,
                vectors: &vectors,
                social: &social,
                now: target.at,
                salt,
                weights: variant.weights,
            };
            score.record(&rank(&signals, open.iter().copied()), &target.title);
        }
    }
}

impl Report {
    /// The report as the lines a job logs, the home's weights first.
    pub fn lines(&self, days: i64) -> Vec<String> {
        let Some((_, home)) = self.scores.first() else {
            return Vec::new();
        };
        let mut lines = vec![format!(
            "{} titles first watched by {} viewers over the last {days} days, replayed against a library of {} titles. Trending is left out: the server keeps no dated record of it.",
            home.replays, self.viewers, self.library
        )];
        lines.extend(self.scores.iter().map(|(variant, score)| {
            let against = if variant.weights == Weights::HOME {
                String::new()
            } else {
                format!(" ({:+.1} points against the home)", 100.0 * (score.hit_rate() - home.hit_rate()))
            };
            format!(
                "{}: For You held {:.1}% of them{against}, mean reciprocal rank {:.3}, {:.1}% of the library shown, variety {:.2}",
                variant.name,
                100.0 * score.hit_rate(),
                score.reciprocal_rank(),
                100.0 * score.coverage(self.library),
                score.variety()
            )
        }));
        lines
    }
}

#[cfg(test)]
mod tests;
