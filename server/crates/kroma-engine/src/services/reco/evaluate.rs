//! The backtest: every title a viewer went on to finish, ranked from what they
//! had done before it, with the home's weights and with each variant beside them.

use std::collections::{HashMap, HashSet};

use crate::db::{Asked, Engagement, ForYouShown, TitleFacts, ViewingEvent};
use crate::services::sections::VectorCache;

use super::catalog::{Catalog, Title, Traits};
use super::rank::{self, rank, shared_genres, spread, Scored, Signals, Weights};
use super::replay::{self, Target};
use super::taste::Taste;
use super::VECTOR_SEEDS;

mod beside;
mod contest;
mod found;
mod learnt;
mod listed;
mod order;
mod past;
mod rows;
mod uptake;
mod variants;

use found::Found;
pub use learnt::Contest;
pub use listed::Taught;
pub use order::OrderContest;
pub use past::Past;
pub use rows::RowsTaken;
pub use uptake::Uptake;
pub use variants::VARIANTS;

const ROW: usize = 20;
const DAY: i64 = 86_400;

/// One set of weights a replay ranks with, and the traits its catalogue is
/// built from.
#[derive(Debug, Clone, Copy)]
pub struct Variant {
    pub name: &'static str,
    pub weights: Weights,
    pub traits: Traits,
}

/// How one variant did over every replayed title.
#[derive(Debug, Default)]
pub struct Score {
    pub replays: usize,
    pub hits: usize,
    reciprocal: f64,
    shown: HashSet<String>,
    variety: f64,
    rows: usize,
    places: Vec<usize>,
}

impl Score {
    fn record(&mut self, ranked: &[Scored], target: &str) {
        let Some(place) = ranked.iter().position(|s| s.title.facts.id == target) else {
            return;
        };
        let row = spread(ranked, ROW);
        self.replays += 1;
        self.places.push(place);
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

    /// How many replayed titles this score placed higher than `home` did, and
    /// how many lower.
    pub fn moved(&self, home: &Score) -> (usize, usize) {
        let pairs = || self.places.iter().zip(&home.places);
        let higher = pairs().filter(|(mine, theirs)| mine < theirs).count();
        let lower = pairs().filter(|(mine, theirs)| mine > theirs).count();
        (higher, lower)
    }

    /// How much higher than `home` this score placed the same titles, each
    /// place counted by how many times higher it is, and how much of that
    /// chance alone would explain.
    fn lead(&self, home: &Score) -> (f64, f64) {
        let leads: Vec<f64> = self
            .places
            .iter()
            .zip(&home.places)
            .map(|(mine, theirs)| ((theirs + 1) as f64 / (mine + 1) as f64).ln())
            .collect();
        let count = leads.len().max(1) as f64;
        let mean = leads.iter().sum::<f64>() / count;
        let spread = leads.iter().map(|lead| (lead - mean).powi(2)).sum::<f64>() / count;
        (mean, (spread / count).sqrt())
    }

    /// The score as the line a job logs, held against the home's when given.
    fn line(&self, name: &str, home: Option<&Score>, library: usize) -> String {
        let against = home.map_or_else(String::new, |home| {
            let (higher, lower) = self.moved(home);
            let points = 100.0 * (self.hit_rate() - home.hit_rate());
            format!(" ({points:+.1} points against the home, {higher} titles placed higher and {lower} lower)")
        });
        format!(
            "{name}: For You held {:.1}% of them{against}, mean reciprocal rank {:.3}, {:.1}% of the library shown, variety {:.2}",
            100.0 * self.hit_rate(),
            self.reciprocal_rank(),
            100.0 * self.coverage(library),
            self.variety()
        )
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

/// What a replay reads: the library, every viewer's dated events, what they
/// asked for, what For You showed them, and the embeddings while a module
/// provides them.
pub struct Replay<'a> {
    pub library: &'a [TitleFacts],
    pub events: &'a [ViewingEvent],
    pub asked: &'a [Asked],
    pub shown: &'a [ForYouShown],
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
        let catalogs = catalogs(self.library);
        let mut scores: Vec<(Variant, Score)> = VARIANTS.iter().map(|v| (*v, Score::default())).collect();
        for (done, target) in targets.iter().enumerate() {
            let moment = self.moment(target);
            for (traits, catalog) in &catalogs {
                let scores = scores.iter_mut().filter(|(variant, _)| variant.traits == *traits);
                self.replay(catalog, &moment, scores);
            }
            if !go_on(done + 1, targets.len()) {
                break;
            }
        }
        let viewers: HashSet<&str> = targets.iter().map(|t| t.user_id.as_str()).collect();
        Report {
            viewers: viewers.len(),
            library: self.library.len(),
            scores,
        }
    }

    fn near(&self, taste: &Taste) -> HashMap<String, f32> {
        let seeds: Vec<String> = taste.liked.iter().take(VECTOR_SEEDS).map(|(id, _)| id.clone()).collect();
        self.vectors.nearest_to_any(&seeds)
    }

    fn moment<'t>(&self, target: &'t Target) -> Moment<'t> {
        Moment {
            target,
            history: replay::history_before(self.events, &target.user_id, target.at),
            social: rank::cowatched(&replay::household_before(self.events, target.at), &target.user_id),
            salt: rank::salt(&target.user_id, target.at.div_euclid(DAY)),
        }
    }

    fn replay<'s>(&self, catalog: &Catalog, moment: &Moment, scores: impl Iterator<Item = &'s mut (Variant, Score)>) {
        let at = moment.target.at;
        let taste = Taste::read(catalog, &moment.history, at);
        let open = open(catalog, &taste, at);
        let vectors = self.near(&taste);
        for (variant, score) in scores {
            let signals = Signals {
                taste: &taste,
                vectors: &vectors,
                social: &moment.social,
                now: at,
                salt: moment.salt,
                weights: variant.weights,
            };
            score.record(&rank(&signals, open.iter().copied()), &moment.target.title);
        }
    }
}

fn open<'c>(catalog: &'c Catalog, taste: &Taste, at: i64) -> Vec<&'c Title> {
    let arrived = catalog.titles.iter().filter(|title| title.facts.added_at <= at);
    arrived.filter(|title| !taste.seen.contains(&title.facts.id)).collect()
}

struct Moment<'t> {
    target: &'t Target,
    history: HashMap<String, Engagement>,
    social: HashMap<String, f32>,
    salt: u64,
}

fn catalogs(library: &[TitleFacts]) -> Vec<(Traits, Catalog)> {
    let mut built: Vec<(Traits, Catalog)> = Vec::new();
    for variant in &VARIANTS {
        if !built.iter().any(|(traits, _)| *traits == variant.traits) {
            built.push((variant.traits, Catalog::build_with(library.to_vec(), &variant.traits)));
        }
    }
    built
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
            let is_home = variant.weights == Weights::HOME && variant.traits == Traits::HOME;
            score.line(variant.name, (!is_home).then_some(home), self.library)
        }));
        lines
    }
}

#[cfg(test)]
mod tests;
