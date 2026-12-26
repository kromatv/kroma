//! The backtest of what ties two films together: the films TMDB lists beside
//! each film of the library, looked for without its list, by what the lists of
//! the other films taught.

use std::collections::HashSet;

use super::super::beside::{copy_of, place_on_list, pull, Nearness, Seed, Ties, TIES};
use super::super::catalog::{Catalog, Title, Traits};
use super::super::learn::choice::{self, fit, Start};
use super::{Found, Replay};

type Choice = choice::Choice<{ TIES.len() }>;

const SEEDS: usize = 1_000;
const LEFT: usize = 60;
const HOLD: f64 = 8.0;
const HALVES: usize = 2;
const TIES_OFFERED: Ties = Nearness::RAIL.ties;

/// What the lists taught, and how well it finds the films on the ones it was
/// not taught by.
pub struct Taught {
    films: usize,
    weights: Ties,
    reach: Ties,
    offered: Found,
    learnt: Found,
    higher: usize,
    lower: usize,
}

struct Case<'c> {
    title: &'c Title,
    others: Vec<&'c Title>,
    listed: Vec<bool>,
}

impl<'c> Case<'c> {
    fn of(title: &'c Title, catalog: &'c Catalog) -> Self {
        let saga = title.facts.collection;
        let others: Vec<&Title> = catalog
            .titles
            .iter()
            .filter(|other| !other.facts.show && copy_of(other) != copy_of(title))
            .filter(|other| saga.is_none() || other.facts.collection != saga)
            .collect();
        Self {
            title,
            listed: others
                .iter()
                .map(|other| place_on_list(title, other) > 0.0)
                .collect(),
            others,
        }
    }

    fn sought(&self) -> impl Iterator<Item = usize> + '_ {
        (0..self.listed.len()).filter(|index| self.listed[*index])
    }

    fn choices(&self, ties: &[Ties], turn: usize) -> Vec<Choice> {
        let left = self.left(ties, turn);
        self.sought()
            .map(|index| {
                let among: Vec<Ties> = std::iter::once(ties[index]).chain(left.clone()).collect();
                Choice::new(&self.title.facts.id, (&among, 0), turn)
            })
            .collect()
    }

    // At most 60 of the films that are not listed, spread evenly over them.
    fn left(&self, ties: &[Ties], turn: usize) -> Vec<Ties> {
        let unlisted: Vec<Ties> = ties
            .iter()
            .zip(&self.listed)
            .filter(|(_, listed)| !**listed)
            .map(|(ties, _)| *ties)
            .collect();
        let step = unlisted.len().div_ceil(LEFT).max(1);
        unlisted
            .into_iter()
            .skip(turn % step)
            .step_by(step)
            .collect()
    }

    fn places(&self, weights: &Ties, ties: &[Ties]) -> Vec<usize> {
        let pulls: Vec<f32> = ties.iter().map(|ties| pull(weights, ties)).collect();
        self.sought()
            .map(|index| {
                let unlisted = pulls
                    .iter()
                    .zip(&self.listed)
                    .filter(|(_, listed)| !**listed);
                unlisted.filter(|(pull, _)| **pull >= pulls[index]).count()
            })
            .collect()
    }
}

impl Replay<'_> {
    /// `None` when TMDB lists no film of the library beside another.
    pub fn taught(&self) -> Option<Taught> {
        let catalog = Catalog::build_with(self.library.to_vec(), &Traits::BESIDE);
        let seeds = seeds(&catalog);
        let mut halves: [Vec<Choice>; HALVES] = Default::default();
        for (turn, seed) in seeds.iter().enumerate() {
            let case = Case::of(seed, &catalog);
            halves[turn % HALVES].extend(case.choices(&self.ties(&case), turn));
        }
        let mut taught = Taught::by(&halves)?;
        let taught_by = halves.each_ref().map(|half| learnt(half.iter()));
        for (turn, seed) in seeds.iter().enumerate() {
            let case = Case::of(seed, &catalog);
            taught.judge(&case, (&taught_by[(turn + 1) % HALVES], &self.ties(&case)));
        }
        Some(taught)
    }

    fn ties(&self, case: &Case) -> Vec<Ties> {
        let vectors = self
            .vectors
            .nearest_to_any(std::slice::from_ref(&case.title.facts.id));
        let seed = Seed {
            title: case.title,
            vectors: &vectors,
            seen: &HashSet::new(),
        };
        seed.ties(&case.others)
    }
}

impl Taught {
    fn by(halves: &[Vec<Choice>; HALVES]) -> Option<Self> {
        let all: Vec<&Choice> = halves.iter().flatten().collect();
        (!all.is_empty()).then(|| Self {
            films: 0,
            weights: learnt(all.iter().copied()),
            reach: choice::spread(&all).map(|spread| spread as f32),
            offered: Found::default(),
            learnt: Found::default(),
            higher: 0,
            lower: 0,
        })
    }

    fn judge(&mut self, case: &Case, (weights, ties): (&Ties, &[Ties])) {
        self.films += usize::from(case.sought().next().is_some());
        let offered = case.places(&TIES_OFFERED, ties);
        for (offered, learnt) in offered.into_iter().zip(case.places(weights, ties)) {
            self.offered.record(offered);
            self.learnt.record(learnt);
            self.higher += usize::from(learnt < offered);
            self.lower += usize::from(learnt > offered);
        }
    }

    /// The rail with the ties weighed as the lists taught, and the list itself
    /// as large a share of the whole as it has today.
    pub fn nearness(&self) -> Nearness {
        let whole = |ties: &Ties| ties.iter().map(|weight| weight.abs()).sum::<f32>();
        Nearness {
            listed: Nearness::RAIL.listed * whole(&self.weights) / whole(&TIES_OFFERED),
            ties: self.weights,
            ..Nearness::RAIL
        }
    }

    /// The trial as the lines a job logs.
    pub fn lines(&self) -> Vec<String> {
        let sought = "a listed film";
        vec![
            format!(
                "{} films TMDB lists beside {} films of the library, sagas left out, looked for without their list.",
                self.offered.pairs, self.films
            ),
            self.offered.line(("ties weighed as offered", sought)),
            format!(
                "{}, {} films placed higher and {} lower",
                self.learnt.line(("ties weighed as the other half of the lists taught", sought)),
                self.higher, self.lower
            ),
            format!("What the lists taught, the weight then how far it moves a film: {}", self.lessons()),
        ]
    }

    fn lessons(&self) -> String {
        let mut lessons: Vec<(&str, f32, f32)> = TIES
            .iter()
            .map(|(tie, name)| {
                let weight = self.weights[*tie as usize];
                (*name, weight, weight * self.reach[*tie as usize])
            })
            .collect();
        lessons.sort_by(|a, b| b.2.abs().total_cmp(&a.2.abs()));
        let told = lessons
            .iter()
            .map(|(name, weight, moves)| format!("{name} {weight:+.2} ({moves:+.2})"));
        told.collect::<Vec<_>>().join(", ")
    }
}

fn learnt<'c>(choices: impl Iterator<Item = &'c Choice>) -> Ties {
    let start = Start {
        weights: &Ties::default(),
        hold: HOLD,
    };
    fit(&choices.collect::<Vec<_>>(), &start)
}

fn seeds(catalog: &Catalog) -> Vec<&Title> {
    let held = |tmdb: &u64| catalog.by_provider(false, *tmdb).is_some();
    let films = catalog.titles.iter().filter(|title| !title.facts.show);
    let told: Vec<&Title> = films
        .filter(|film| film.facts.also_liked.iter().any(held))
        .collect();
    let step = told.len().div_ceil(SEEDS).max(1);
    told.into_iter().step_by(step).collect()
}

#[cfg(test)]
mod tests;
