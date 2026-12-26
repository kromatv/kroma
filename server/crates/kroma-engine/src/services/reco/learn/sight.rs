use std::collections::HashMap;

use super::super::catalog::{Kind, Title};
use super::super::rank::{freshness_over, quality, span};
use super::super::season;
use super::super::taste::Taste;
use super::{Habits, Reading, Signal, DAY};

const KINDS: [(Signal, Kind); Kind::COUNT] = [
    (Signal::Genres, Kind::Genre),
    (Signal::Cast, Kind::Cast),
    (Signal::Directors, Kind::Director),
    (Signal::Decade, Kind::Decade),
    (Signal::Form, Kind::Form),
    (Signal::Themes, Kind::Theme),
    (Signal::Studios, Kind::Studio),
];

const JUST_IN_DAYS: f32 = 4.0;
const MONTH_DAYS: f32 = 30.0;
const HALF_YEAR_DAYS: f32 = 180.0;
const RELEASE_HALF_LIFE_YEARS: f32 = 3.0;
const MANY_VOTES: f32 = 30_000.0;
const SHOWN_DAYS: f32 = 14.0;
const SECONDS_IN_YEAR: f32 = 365.25 * DAY as f32;

type Fit = fn(&Sight<'_>, &Title) -> Option<f32>;
type Fact = fn(&Sight<'_>, &Title) -> f32;

// Read on their own scale, then stretched over the titles read together.
const FITS: [(Signal, Fit); 5] = [
    (Signal::Recent, |sight, title| {
        Some(sight.taste.recent_affinity(title))
    }),
    (Signal::Interests, |sight, title| {
        Some(sight.taste.interest_affinity(title))
    }),
    (Signal::ThisHour, |sight, title| {
        Some(sight.habits.at_this_hour(title))
    }),
    (Signal::Refused, |sight, title| {
        Some(sight.habits.refused(title))
    }),
    (Signal::Embeddings, |sight, title| {
        sight.vectors.get(&title.facts.id).copied()
    }),
];

const FACTS: [(Signal, Fact); 15] = [
    (Signal::Rating, |_, title| quality(title)),
    (Signal::Votes, |_, title| votes(title)),
    (Signal::Household, |sight, title| {
        held(sight.household, title)
    }),
    (Signal::Trending, |sight, title| held(sight.trending, title)),
    (Signal::Fresh, |sight, title| sight.added(title, MONTH_DAYS)),
    (Signal::JustIn, |sight, title| {
        sight.added(title, JUST_IN_DAYS)
    }),
    (Signal::Lately, |sight, title| {
        sight.added(title, HALF_YEAR_DAYS)
    }),
    (Signal::Released, |sight, title| sight.released(title)),
    (Signal::Similar, |sight, title| {
        held(&sight.taste.similar, title)
    }),
    (Signal::Saved, |sight, title| {
        f32::from(sight.taste.saved.contains(&title.facts.id))
    }),
    (Signal::AskedFor, |sight, title| {
        f32::from(sight.asked.get(&title.facts.id) == Some(&true))
    }),
    (Signal::AskedByAnother, |sight, title| {
        f32::from(sight.asked.get(&title.facts.id) == Some(&false))
    }),
    (Signal::Saga, |sight, title| {
        sight.habits.carries_on(title, sight.now)
    }),
    (Signal::Season, |sight, title| {
        season::fits(title, sight.now)
    }),
    (Signal::Shown, |sight, title| sight.shown(title)),
];

/// One viewer at one moment: everything a [`Reading`] is made from.
pub struct Sight<'a> {
    pub taste: &'a Taste,
    pub habits: &'a Habits,
    /// Cosine of each title's embedding to what the viewer liked. Absent
    /// entries carry no datum.
    pub vectors: &'a HashMap<String, f32>,
    /// What the rest of the household watched, on 0..1.
    pub household: &'a HashMap<String, f32>,
    /// What everybody watches these days, on 0..1. A replay has no record of
    /// it, so no choice ever moves its weight.
    pub trending: &'a HashMap<String, f32>,
    /// The titles somebody asked for, `true` when it was this viewer.
    pub asked: &'a HashMap<String, bool>,
    /// On how many days For You showed them each title.
    pub shown: &'a HashMap<String, u32>,
    pub now: i64,
}

impl Sight<'_> {
    /// What every signal says of each title of `pool`, in its order.
    pub fn read(&self, pool: &[&Title]) -> Vec<Reading> {
        let mut readings = vec![Reading::default(); pool.len()];
        let mut put = |signal: Signal, values: Vec<f32>| {
            for (reading, value) in readings.iter_mut().zip(values) {
                reading[signal as usize] = value;
            }
        };
        let fits: Vec<_> = pool.iter().map(|title| self.taste.by_kind(title)).collect();
        let spread =
            span(fits.iter().map(|fit| fit.iter().sum())).map_or(1.0, |(_, spread)| spread);
        for (signal, kind) in KINDS {
            put(
                signal,
                fits.iter().map(|fit| fit[kind as usize] / spread).collect(),
            );
        }
        for (signal, fit) in FITS {
            put(
                signal,
                stretched(pool.iter().map(|title| fit(self, title)).collect()),
            );
        }
        for (signal, fact) in FACTS {
            put(signal, pool.iter().map(|title| fact(self, title)).collect());
        }
        readings
    }

    fn added(&self, title: &Title, half_life_days: f32) -> f32 {
        freshness_over(half_life_days, title.facts.added_at, self.now)
    }

    fn released(&self, title: &Title) -> f32 {
        let this_year = 1970.0 + self.now as f32 / SECONDS_IN_YEAR;
        title.facts.year.map_or(0.0, |year| {
            let age = (this_year - year as f32).max(0.0);
            0.5f32.powf(age / RELEASE_HALF_LIFE_YEARS)
        })
    }

    fn shown(&self, title: &Title) -> f32 {
        let days = self.shown.get(&title.facts.id).copied().unwrap_or(0) as f32;
        (days.ln_1p() / SHOWN_DAYS.ln_1p()).min(1.0)
    }
}

fn stretched(values: Vec<Option<f32>>) -> Vec<f32> {
    let told = || values.iter().flatten().copied();
    let Some((low, spread)) = span(told()) else {
        return vec![0.0; values.len()];
    };
    let middle = told().sum::<f32>() / told().count() as f32;
    values
        .iter()
        .map(|value| (value.unwrap_or(middle) - low) / spread)
        .collect()
}

fn votes(title: &Title) -> f32 {
    let votes = title.facts.votes.unwrap_or(0) as f32;
    (votes.ln_1p() / MANY_VOTES.ln_1p()).min(1.0)
}

fn held(scores: &HashMap<String, f32>, title: &Title) -> f32 {
    scores.get(&title.facts.id).copied().unwrap_or(0.0)
}

#[cfg(test)]
mod tests;
