use std::collections::HashMap;

use crate::db::Engagement;

use super::super::catalog::{Catalog, Title};
use super::super::taste::leaning::Leaning;
use super::super::taste::weight;

const HOUR: i64 = 3_600;
const DAY: i64 = 24 * HOUR;
const HALF_A_DAY: i64 = DAY / 2;
const SAGA_HALF_LIFE_DAYS: f32 = 30.0;
const LATER_PART: f32 = 0.5;

/// What a viewer's history says beyond their taste: what they turn away from,
/// what they watch at this hour, and the sagas they have begun.
#[derive(Debug, Default)]
pub struct Habits {
    refused: Leaning,
    hour: Leaning,
    sagas: HashMap<u64, Begun>,
}

#[derive(Debug, Default)]
struct Begun {
    reached: Option<u32>,
    last_at: i64,
}

impl Habits {
    #[tracing::instrument(level = "trace", skip_all, name = "Habits::read")]
    pub fn read(catalog: &Catalog, history: &HashMap<String, Engagement>, now: i64) -> Self {
        let weighed: Vec<(&Title, &Engagement, f32)> = history
            .iter()
            .filter_map(|(id, engagement)| {
                let title = catalog.get(id)?;
                Some((title, engagement, weight(engagement, title.facts.show, now)))
            })
            .collect();
        let refused = weighed.iter().filter(|(_, _, weight)| *weight < 0.0);
        let liked = weighed.iter().filter(|(_, _, weight)| *weight > 0.0);
        Self {
            refused: Leaning::of(refused.map(|(title, _, weight)| (*title, -weight))),
            hour: Leaning::of(
                liked.map(|(title, e, weight)| (*title, weight * same_hour(e.last_at, now))),
            ),
            sagas: sagas(&weighed),
        }
    }

    /// How much a title is like what the viewer dropped or turned down.
    pub fn refused(&self, title: &Title) -> f32 {
        self.refused.fit(title)
    }

    /// How much a title is like what they watch around this hour of the day.
    pub fn at_this_hour(&self, title: &Title) -> f32 {
        self.hour.fit(title)
    }

    /// Whether a title carries on a saga they have begun, on 0..1: halved for
    /// a part before the last one they finished, and every 30 days since.
    pub fn carries_on(&self, title: &Title, now: i64) -> f32 {
        let Some(begun) = title
            .facts
            .collection
            .and_then(|saga| self.sagas.get(&saga))
        else {
            return 0.0;
        };
        let days = (now - begun.last_at).max(0) as f32 / DAY as f32;
        let place = if title.facts.year > begun.reached {
            1.0
        } else {
            LATER_PART
        };
        place * 0.5f32.powf(days / SAGA_HALF_LIFE_DAYS)
    }
}

fn same_hour(at: i64, now: i64) -> f32 {
    let apart = (at - now).rem_euclid(DAY);
    1.0 - apart.min(DAY - apart) as f32 / HALF_A_DAY as f32
}

fn sagas(weighed: &[(&Title, &Engagement, f32)]) -> HashMap<u64, Begun> {
    let mut sagas: HashMap<u64, Begun> = HashMap::new();
    for (title, engagement, weight) in weighed {
        let Some(saga) = title
            .facts
            .collection
            .filter(|_| *weight > 0.0 && engagement.finished > 0)
        else {
            continue;
        };
        let begun = sagas.entry(saga).or_default();
        begun.reached = begun.reached.max(title.facts.year);
        begun.last_at = begun.last_at.max(engagement.last_at);
    }
    sagas
}

#[cfg(test)]
mod tests;
