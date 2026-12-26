use std::collections::HashMap;

use super::super::catalog::Title;
use super::super::rank::Scored;
use super::choice::{fit, likelihood, spread, Choice, Start};
use super::{Reading, SIGNALS};

const WARMTHS: [f32; 7] = [1.0, 2.0, 4.0, 8.0, 16.0, 32.0, 64.0];
const VIEWER_HOLD: f64 = 4.0;

/// How a household's choices weigh the signals, and how each viewer's own do.
#[derive(Debug, Clone)]
pub struct Model {
    warmth: f32,
    start: Reading,
    household: Reading,
    viewers: HashMap<String, Reading>,
    spread: Reading,
}

/// What a model made of one signal: how far it moves a title that stands out
/// by it, in the household's choices and in the home's own weights.
#[derive(Debug, Clone, Copy, PartialEq)]
pub struct Lesson {
    pub signal: &'static str,
    pub learnt: f32,
    pub home: f32,
}

impl Model {
    /// The model `choices` make, each signal held to the home's own weight as
    /// if `hold` choices had said so.
    pub fn learn(choices: &[Choice], hold: f64) -> Self {
        let all: Vec<&Choice> = choices.iter().collect();
        let warmth = warmth(&all);
        let start = home(warmth);
        let household = fit(
            &all,
            &Start {
                weights: &start,
                hold,
            },
        );
        let mut by_viewer: HashMap<&str, Vec<&Choice>> = HashMap::new();
        for choice in choices {
            by_viewer.entry(&choice.viewer).or_default().push(choice);
        }
        let own = Start {
            weights: &household,
            hold: hold * VIEWER_HOLD,
        };
        Self {
            warmth,
            viewers: by_viewer
                .into_iter()
                .map(|(viewer, choices)| (viewer.to_string(), fit(&choices, &own)))
                .collect(),
            spread: spread(&all).map(|spread| spread as f32),
            start,
            household,
        }
    }

    /// The same model, every viewer ranked for as the household is.
    pub fn for_all_alike(&self) -> Self {
        Self {
            viewers: HashMap::new(),
            ..self.clone()
        }
    }

    /// `pool` scored for `viewer` from its `readings`, the best first, on the
    /// scale the home's own weights score on.
    pub fn rank<'a>(
        &self,
        viewer: &str,
        (pool, readings): (&[&'a Title], &[Reading]),
    ) -> Vec<Scored<'a>> {
        let weights = self.viewers.get(viewer).unwrap_or(&self.household);
        let mut scored: Vec<Scored> = pool
            .iter()
            .zip(readings)
            .map(|(title, reading)| Scored {
                title,
                score: weighed(weights, reading) / self.warmth,
            })
            .collect();
        scored.sort_by(|a, b| {
            b.score
                .total_cmp(&a.score)
                .then_with(|| a.title.facts.id.cmp(&b.title.facts.id))
        });
        scored
    }

    /// What was learnt of every signal, the one that counts most first.
    pub fn lessons(&self) -> Vec<Lesson> {
        let mut lessons: Vec<Lesson> = SIGNALS
            .iter()
            .enumerate()
            .map(|(k, (_, signal, _))| Lesson {
                signal,
                learnt: self.household[k] * self.spread[k],
                home: self.start[k] * self.spread[k],
            })
            .collect();
        lessons.sort_by(|a, b| b.learnt.abs().total_cmp(&a.learnt.abs()));
        lessons
    }
}

fn weighed(weights: &Reading, reading: &Reading) -> f32 {
    weights.iter().zip(reading).map(|(w, r)| w * r).sum()
}

fn home(warmth: f32) -> Reading {
    SIGNALS.map(|(_, _, weight)| warmth * weight)
}

fn warmth(choices: &[&Choice]) -> f32 {
    let told = |warmth: f32| likelihood(choices, &home(warmth));
    WARMTHS
        .into_iter()
        .max_by(|a, b| told(*a).total_cmp(&told(*b)))
        .unwrap_or(1.0)
}

#[cfg(test)]
mod tests;
