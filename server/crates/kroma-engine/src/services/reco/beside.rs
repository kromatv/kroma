//! What to watch beside one title: the rest of its saga, then what is made of
//! the same things, what TMDB lists next to it and what reads alike.

use std::collections::{HashMap, HashSet};

use super::catalog::{Catalog, Title};
use super::rank::{best_first, Scored};

mod ties;

pub use ties::{Tie, Ties, TIES};

const LISTED: usize = 20;

/// How much each signal counts in what is offered beside a title.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Nearness {
    /// How many other parts of its saga lead.
    pub saga: usize,
    /// The place of one on the list TMDB recommends beside the other.
    pub listed: f32,
    /// What ties the two together.
    pub ties: Ties,
}

impl Nearness {
    /// What a title page and the end of a film offer with, each tie weighed as
    /// the lists of TMDB taught it.
    pub const RAIL: Self = Self {
        saga: 8,
        listed: 11.0,
        ties: [0.0; TIES.len()],
    }
    .with(Tie::Themes, 26.0)
    .with(Tie::Genres, 4.6)
    .with(Tie::Embeddings, 3.2)
    .with(Tie::Traits, 2.6)
    .with(Tie::Fame, 2.0)
    .with(Tie::Drawn, 0.8)
    .with(Tie::SameFame, 0.7);

    /// The same with `tie` counting for `weight`.
    pub const fn with(mut self, tie: Tie, weight: f32) -> Self {
        self.ties[tie as usize] = weight;
        self
    }
}

/// The title something is looked for beside.
pub struct Seed<'a> {
    pub title: &'a Title,
    /// Cosine of each title's embedding to the seed's. Absent entries carry
    /// no datum.
    pub vectors: &'a HashMap<String, f32>,
    /// What the viewer has already watched or started.
    pub seen: &'a HashSet<String>,
}

/// What each signal says of one title beside a seed.
pub struct Beside<'a> {
    title: &'a Title,
    listed: f32,
    ties: Ties,
}

impl Seed<'_> {
    /// What each signal says of every title of `catalog` that `open` keeps, the
    /// seed left out.
    pub fn read<'t>(&self, catalog: &'t Catalog, open: impl Fn(&Title) -> bool) -> Vec<Beside<'t>> {
        let others = catalog
            .titles
            .iter()
            .filter(|title| copy_of(title) != copy_of(self.title));
        let pool: Vec<&Title> = others.filter(|title| open(title)).collect();
        let ties = self.ties(&pool);
        let read = pool.into_iter().zip(ties);
        read.map(|(title, ties)| Beside {
            title,
            listed: place_on_list(self.title, title).max(place_on_list(title, self.title)),
            ties,
        })
        .collect()
    }

    /// `read` in the order it is offered: the parts of the seed's saga, the
    /// next one first, then the nearest titles, what the viewer has seen after
    /// what they have not. A film held twice is offered once, and one already
    /// seen leads only when there is no other.
    pub fn offer<'t>(&self, read: &[Beside<'t>], nearness: &Nearness) -> Vec<&'t Title> {
        let mut held = HashSet::new();
        let mut offered: Vec<&Title> = nearest(read, nearness)
            .into_iter()
            .map(|scored| scored.title)
            .filter(|title| held.insert(copy_of(title)))
            .collect();
        offered.sort_by_key(|title| self.is_seen(title));
        let mut offered = self.led_by_the_saga(offered, nearness.saga);
        if let Some(open) = offered.iter().position(|title| !self.is_seen(title)) {
            offered[..=open].rotate_right(1);
        }
        offered
    }

    fn led_by_the_saga<'t>(&self, offered: Vec<&'t Title>, most: usize) -> Vec<&'t Title> {
        let own = part(self.title);
        let mut parts: Vec<&Title> = offered
            .iter()
            .copied()
            .filter(|title| self.shares_a_saga(title))
            .collect();
        parts.sort_by_key(|title| (self.is_seen(title), part(title) < own, part(title)));
        parts.truncate(most);
        let leading: HashSet<&str> = parts.iter().map(|title| title.facts.id.as_str()).collect();
        let others = offered
            .into_iter()
            .filter(|title| !leading.contains(title.facts.id.as_str()));
        parts.iter().copied().chain(others).collect()
    }

    fn shares_a_saga(&self, title: &Title) -> bool {
        self.title.facts.collection.is_some()
            && self.title.facts.collection == title.facts.collection
    }

    fn is_seen(&self, title: &Title) -> bool {
        self.seen.contains(&title.facts.id)
    }
}

fn nearest<'t>(read: &[Beside<'t>], nearness: &Nearness) -> Vec<Scored<'t>> {
    best_first(read.iter().map(|beside| Scored {
        title: beside.title,
        score: nearness.listed * beside.listed + pull(&nearness.ties, &beside.ties),
    }))
}

/// How strongly `ties` hold two titles together, each counting by its weight.
pub fn pull(weights: &Ties, ties: &Ties) -> f32 {
    weights
        .iter()
        .zip(ties)
        .map(|(weight, tie)| weight * tie)
        .sum()
}

pub(super) fn place_on_list(by: &Title, other: &Title) -> f32 {
    let Some(tmdb) = other
        .facts
        .tmdb_id
        .filter(|_| by.facts.show == other.facts.show)
    else {
        return 0.0;
    };
    let mut listed = by.facts.also_liked.iter().take(LISTED);
    listed
        .position(|id| *id == tmdb)
        .map_or(0.0, |place| 1.0 - place as f32 / LISTED as f32)
}

fn part(title: &Title) -> (Option<u32>, Option<u64>) {
    (title.facts.year, title.facts.tmdb_id)
}

pub(super) fn copy_of(title: &Title) -> (Option<u64>, &str) {
    match title.facts.tmdb_id.filter(|_| !title.facts.show) {
        Some(tmdb) => (Some(tmdb), ""),
        None => (None, &title.facts.id),
    }
}

#[cfg(test)]
mod tests;
