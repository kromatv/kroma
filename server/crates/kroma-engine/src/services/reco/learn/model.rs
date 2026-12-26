use std::collections::HashMap;

use serde::{Deserialize, Serialize};

use super::super::catalog::Title;
use super::super::rank::{best_first, span, swayed, Scored, Weights};
use super::choice::{fit, likelihood, spread, Choice, Start};
use super::{Reading, SIGNALS};

const WARMTHS: [f32; 7] = [1.0, 2.0, 4.0, 8.0, 16.0, 32.0, 64.0];
const VIEWER_HOLD: f64 = 4.0;

/// How a household's choices weigh the signals, and how each viewer's own do.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct Model {
    signals: Vec<String>,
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
        let own = Start {
            weights: &household,
            hold: hold * VIEWER_HOLD,
        };
        Self {
            signals: names(),
            warmth,
            viewers: by_viewer(choices)
                .into_iter()
                .map(|(viewer, choices)| (viewer.to_string(), fit(&choices, &own)))
                .collect(),
            spread: spread(&all).map(|spread| spread as f32),
            start,
            household,
        }
    }

    /// The model `json` holds. `None` when it weighs other signals than this
    /// version reads.
    pub fn from_json(json: &str) -> Option<Self> {
        let model: Self = serde_json::from_str(json).ok()?;
        (model.signals == names()).then_some(model)
    }

    pub fn to_json(&self) -> serde_json::Result<String> {
        serde_json::to_string(self)
    }

    /// The same model, every viewer ranked for as the household is.
    pub fn for_all_alike(&self) -> Self {
        Self {
            viewers: HashMap::new(),
            ..self.clone()
        }
    }

    /// `pool` scored for `viewer` from its `readings`, the best first, on 0..1
    /// before the wobble a title has that day.
    pub fn rank<'a>(
        &self,
        (viewer, salt): (&str, u64),
        (pool, readings): (&[&'a Title], &[Reading]),
    ) -> Vec<Scored<'a>> {
        let weights = self.viewers.get(viewer).unwrap_or(&self.household);
        let pulls: Vec<f32> = readings
            .iter()
            .map(|reading| weights.iter().zip(reading).map(|(w, r)| w * r).sum())
            .collect();
        let (low, spread) = span(pulls.iter().copied()).unwrap_or((0.0, 1.0));
        best_first(pool.iter().zip(pulls).map(|(title, pull)| Scored {
            title,
            score: swayed(
                (pull - low) / spread,
                Weights::HOME.sway,
                (salt, &title.facts.id),
            ),
        }))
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

fn by_viewer(choices: &[Choice]) -> HashMap<&str, Vec<&Choice>> {
    let mut theirs: HashMap<&str, Vec<&Choice>> = HashMap::new();
    for choice in choices {
        theirs.entry(&choice.viewer).or_default().push(choice);
    }
    theirs
}

fn names() -> Vec<String> {
    SIGNALS
        .iter()
        .map(|(_, name, _)| (*name).to_string())
        .collect()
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
