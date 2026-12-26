//! What to watch beside one title: the rest of its saga, then what is made of
//! the same things, what TMDB lists next to it and what reads alike.

use std::collections::{HashMap, HashSet};

use super::catalog::{Catalog, Title};
use super::rank::{quality, shared_genres, span, Scored};

const LISTED: usize = 20;

/// How much each signal counts in what is offered beside a title: `saga` is
/// how many other parts of its saga lead, the rest are shares of a weighted
/// mean. A signal that says nothing of a title is left out of its mean.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Nearness {
    pub saga: usize,
    /// What the two are made of, as the catalogue weighs its features.
    pub traits: f32,
    /// The place of one on the list TMDB recommends beside the other.
    pub listed: f32,
    /// The cosine of their embeddings, when a module embeds titles.
    pub vector: f32,
    pub rating: f32,
    /// Whether they share a genre at all.
    pub kindred: f32,
}

impl Nearness {
    /// What a title page and the end of a film offer with.
    pub const RAIL: Self = Self {
        saga: 8,
        traits: 1.0,
        listed: 0.6,
        vector: 0.4,
        rating: 0.15,
        kindred: 0.0,
    };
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
    traits: f32,
    listed: f32,
    vector: Option<f32>,
    kindred: f32,
}

impl Seed<'_> {
    /// What each signal says of every film of `catalog` that `open` keeps.
    pub fn read<'t>(&self, catalog: &'t Catalog, open: impl Fn(&Title) -> bool) -> Vec<Beside<'t>> {
        catalog
            .titles
            .iter()
            .filter(|title| !title.facts.show && open(title))
            .map(|title| Beside {
                title,
                traits: self.title.resemblance(title),
                listed: place_on_list(self.title, title).max(place_on_list(title, self.title)),
                vector: self.vectors.get(&title.facts.id).copied(),
                kindred: f32::from(shared_genres(self.title, title) > 0.0),
            })
            .collect()
    }

    /// `read` in the order it is offered: the parts of the seed's saga, the
    /// next one first, then the nearest titles, what the viewer has seen after
    /// what they have not. A film held twice is offered once, the seed never,
    /// and one already seen leads only when there is no other.
    pub fn offer<'t>(&self, read: &[Beside<'t>], nearness: &Nearness) -> Vec<&'t Title> {
        let mut held = HashSet::from([copy_of(self.title)]);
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
    let traits = span(read.iter().map(|b| b.traits));
    let vector = span(read.iter().filter_map(|b| b.vector));
    let mut scored: Vec<Scored> = read
        .iter()
        .map(|beside| {
            let within = |span: Option<(f32, f32)>, value: Option<f32>| {
                span.zip(value)
                    .map(|((low, spread), value)| (value - low) / spread)
            };
            let score = mean([
                (nearness.traits, within(traits, Some(beside.traits))),
                (nearness.vector, within(vector, beside.vector)),
                (nearness.listed, Some(beside.listed)),
                (nearness.rating, Some(quality(beside.title))),
                (nearness.kindred, Some(beside.kindred)),
            ]);
            Scored {
                title: beside.title,
                score,
            }
        })
        .collect();
    scored.sort_by(|a, b| {
        b.score
            .total_cmp(&a.score)
            .then_with(|| a.title.facts.id.cmp(&b.title.facts.id))
    });
    scored
}

fn mean(signals: [(f32, Option<f32>); 5]) -> f32 {
    let told = signals
        .into_iter()
        .filter_map(|(share, value)| Some((share, value?)));
    let (sum, weight) = told.fold((0.0, 0.0), |(sum, weight), (share, value)| {
        (sum + share * value, weight + share)
    });
    sum / weight.max(f32::EPSILON)
}

fn place_on_list(by: &Title, other: &Title) -> f32 {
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
