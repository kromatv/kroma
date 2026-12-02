//! One viewer's taste, read off what they did: a finished film counts for it,
//! a rewatched one for more, one dropped in the first minutes against it, and
//! one they said is not for them against it twice as much. One they said they
//! like counts as finished, one they love as rewatched, whatever they did.

use std::collections::{HashMap, HashSet};

use crate::db::Engagement;
use crate::model::Reaction;

use super::catalog::{Catalog, Feature, Title};
use super::similar;

mod interests;

use interests::Interest;

const DAY: i64 = 86_400;
const HALF_LIFE_DAYS: f32 = 90.0;
const FADED_FLOOR: f32 = 0.35;

const FINISHED: f32 = 1.0;
const REWATCHED: f32 = 0.5;
const SAVED: f32 = 0.5;
const HALFWAY: f32 = 0.5;
const DROPPED: f32 = -0.4;
const NOT_INTERESTED: f32 = -0.8;
const LIKED: f32 = FINISHED;
const LOVED: f32 = FINISHED + REWATCHED;
const DROPPED_BEFORE: f32 = 0.25;
const SETTLED_AFTER_DAYS: i64 = 2;
const SHOW_CEILING: f32 = 1.4;
const EPISODES_TO_CONVINCE: f32 = 3.0;
const SHOW_SAMPLED_AND_LEFT: f32 = -0.3;
const SHOW_SETTLED_AFTER_DAYS: i64 = 7;
const RECENT_DAYS: i64 = 14;

/// How much one title counts for (above zero) or against (below) a viewer's
/// taste. Zero for one they only just started. What they said of it by hand
/// wins over what they did with it: twice a drop against it when it is not for
/// them, a finished title's worth when they like it, a rewatched one's when
/// they love it.
pub fn weight(engagement: &Engagement, show: bool, now: i64) -> f32 {
    let idle_days = (now - engagement.last_at).max(0) / DAY;
    let raw = match engagement.reaction {
        Some(reaction) => reaction_weight(reaction),
        None if show => show_weight(engagement, idle_days),
        None => movie_weight(engagement, idle_days),
    };
    let saved = if engagement.listed { SAVED } else { 0.0 };
    let raw = if raw < 0.0 { raw } else { raw.max(saved) };
    raw * fade(idle_days)
}

fn reaction_weight(reaction: Reaction) -> f32 {
    match reaction {
        Reaction::NotForMe => NOT_INTERESTED,
        Reaction::Like => LIKED,
        Reaction::Love => LOVED,
    }
}

fn movie_weight(e: &Engagement, idle_days: i64) -> f32 {
    if e.finished > 0 {
        return FINISHED + if e.plays > 1 { REWATCHED } else { 0.0 };
    }
    if e.furthest >= HALFWAY {
        return HALFWAY;
    }
    let dropped = e.started > 0 && e.furthest < DROPPED_BEFORE && idle_days >= SETTLED_AFTER_DAYS;
    if dropped {
        DROPPED
    } else {
        0.0
    }
}

fn show_weight(e: &Engagement, idle_days: i64) -> f32 {
    if e.finished == 0 {
        let left = e.started > 0 && idle_days >= SHOW_SETTLED_AFTER_DAYS;
        return if left { SHOW_SAMPLED_AND_LEFT } else { 0.0 };
    }
    SHOW_CEILING * (1.0 - (-(e.finished as f32) / EPISODES_TO_CONVINCE).exp())
}

fn fade(idle_days: i64) -> f32 {
    FADED_FLOOR + (1.0 - FADED_FLOOR) * 0.5f32.powf(idle_days as f32 / HALF_LIFE_DAYS)
}

/// What a viewer likes, as weights over the catalogue's features, with the
/// titles it was read from.
#[derive(Debug, Default)]
pub struct Taste {
    features: HashMap<Feature, f32>,
    norm: f32,
    recent: HashMap<Feature, f32>,
    recent_norm: f32,
    interests: Vec<Interest>,
    /// Titles that counted for the taste, the strongest first.
    pub liked: Vec<(String, f32)>,
    /// Titles a recommendation must not offer again: watched, in flight,
    /// dropped, or one the viewer reacted to. A title only saved is not among them.
    pub seen: HashSet<String>,
    pub saved: HashSet<String>,
    /// What TMDB recommends beside the liked titles, on 0..1.
    pub similar: HashMap<String, f32>,
    last_at: HashMap<String, i64>,
}

impl Taste {
    pub fn read(catalog: &Catalog, history: &HashMap<String, Engagement>, now: i64) -> Self {
        let mut taste = Self::default();
        for (id, engagement) in history {
            let Some(title) = catalog.get(id) else {
                continue;
            };
            taste.note(id, engagement);
            let weight = weight(engagement, title.facts.show, now);
            if weight == 0.0 {
                continue;
            }
            add(&mut taste.features, title, weight);
            if now - engagement.last_at <= RECENT_DAYS * DAY {
                add(&mut taste.recent, title, weight);
            }
            if weight > 0.0 {
                taste.liked.push((id.clone(), weight));
            }
        }
        taste.liked.sort_by(|a, b| b.1.total_cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
        taste.norm = norm(&taste.features);
        taste.recent_norm = norm(&taste.recent);
        taste.interests = interests::split(catalog, &taste.liked);
        taste.similar = similar::recommended(catalog, &taste.liked);
        taste
    }

    fn note(&mut self, id: &str, engagement: &Engagement) {
        self.last_at.insert(id.to_string(), engagement.last_at);
        if engagement.listed {
            self.saved.insert(id.to_string());
        }
        if engagement.started > 0 || engagement.plays > 0 || engagement.reaction.is_some() {
            self.seen.insert(id.to_string());
        }
    }

    pub fn is_blank(&self) -> bool {
        self.norm == 0.0
    }

    pub fn last_at(&self, id: &str) -> i64 {
        self.last_at.get(id).copied().unwrap_or(0)
    }

    /// How well a title fits, on -1..1: the cosine between it and the taste.
    pub fn affinity(&self, title: &Title) -> f32 {
        cosine(&self.features, self.norm, title)
    }

    /// How well a title fits what the viewer watched in the last 14 days, on
    /// -1..1. 0 for every title when they watched nothing in that time.
    pub fn recent_affinity(&self, title: &Title) -> f32 {
        cosine(&self.recent, self.recent_norm, title)
    }

    /// How well a title fits the one of the viewer's few separate interests
    /// it is closest to, on 0..1. 0 for every title when they liked nothing.
    pub fn interest_affinity(&self, title: &Title) -> f32 {
        self.interests.iter().map(|interest| interest.fit(title)).fold(0.0, f32::max)
    }

    /// The feature of `title` that counts most for this viewer, when one does.
    pub fn strongest<'a>(&self, title: &'a Title) -> Option<&'a Feature> {
        title
            .features
            .iter()
            .map(|(feature, value)| (feature, value * self.features.get(feature).copied().unwrap_or(0.0)))
            .filter(|(feature, pull)| *pull > 0.0 && !matches!(feature, Feature::Show(_) | Feature::Decade(_)))
            .max_by(|a, b| a.1.total_cmp(&b.1).then_with(|| b.0.cmp(a.0)))
            .map(|(feature, _)| feature)
    }

    /// The features the viewer leans to, the strongest first, kept to the ones
    /// at least `support` liked titles carry: one film is not a taste.
    pub fn leanings(
        &self,
        catalog: &Catalog,
        support: usize,
        wanted: impl Fn(&Feature) -> bool,
    ) -> Vec<(Feature, f32)> {
        let mut carried: HashMap<&Feature, usize> = HashMap::new();
        for (id, _) in &self.liked {
            let Some(title) = catalog.get(id) else { continue };
            for (feature, _) in &title.features {
                *carried.entry(feature).or_default() += 1;
            }
        }
        let mut out: Vec<(Feature, f32)> = self
            .features
            .iter()
            .filter(|(feature, weight)| {
                **weight > 0.0 && wanted(feature) && carried.get(feature).copied().unwrap_or(0) >= support
            })
            .map(|(feature, weight)| (feature.clone(), *weight))
            .collect();
        out.sort_by(|a, b| b.1.total_cmp(&a.1).then_with(|| a.0.cmp(&b.0)));
        out
    }
}

fn add(into: &mut HashMap<Feature, f32>, title: &Title, weight: f32) {
    for (feature, value) in &title.features {
        *into.entry(feature.clone()).or_default() += weight * value;
    }
}

fn norm(features: &HashMap<Feature, f32>) -> f32 {
    features.values().map(|w| w * w).sum::<f32>().sqrt()
}

fn cosine(features: &HashMap<Feature, f32>, norm: f32, title: &Title) -> f32 {
    if norm == 0.0 {
        return 0.0;
    }
    let dot: f32 = title
        .features
        .iter()
        .map(|(feature, value)| value * features.get(feature).copied().unwrap_or(0.0))
        .sum();
    dot / norm
}

#[cfg(test)]
mod tests;
