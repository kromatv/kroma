//! The recommender: every title as a set of features, one viewer's taste read
//! off what they watched, and the ranking that puts the two together. Nothing
//! here needs a module: an embedder sharpens the ranking when one answers and
//! is not missed when none does.

pub mod beside;
pub mod catalog;
pub mod evaluate;
pub mod genre;
pub mod learn;
pub mod rank;
pub mod replay;
mod season;
mod similar;
pub mod taste;

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use crate::db::{self, Pool};
use crate::state::SharedState;

pub use beside::{Nearness, Seed};
pub use catalog::{Catalog, Feature, Title, Traits};
pub use rank::{Scored, Signals, Weights};
pub use taste::Taste;

/// The catalogue as features, rebuilt when the catalogue changes: it depends
/// on no viewer, so every home shares it.
#[derive(Default)]
pub struct CatalogMemo {
    held: Mutex<Option<(Stamp, Arc<Catalog>)>>,
    beside: Mutex<Option<(Arc<Catalog>, Arc<Catalog>)>>,
}

type Stamp = (u64, (usize, usize, usize));

impl CatalogMemo {
    #[tracing::instrument(level = "trace", skip_all, name = "CatalogMemo::get")]
    pub fn get(&self, state: &SharedState, pool: &Pool) -> Arc<Catalog> {
        let version = (
            state.events.catalog_version(),
            db::counts(pool).unwrap_or_default(),
        );
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some((at, catalog)) = held.as_ref() {
            if *at == version {
                return catalog.clone();
            }
        }
        let facts = db::title_facts(pool).unwrap_or_else(|e| {
            tracing::error!(target: "reco", "reading the catalogue failed: {e:#}");
            Vec::new()
        });
        let catalog = Arc::new(Catalog::build(facts));
        *held = Some((version, catalog.clone()));
        catalog
    }

    /// The same titles weighed by [`Traits::BESIDE`], built from the catalogue
    /// in hand the first time a title is looked at.
    pub fn beside(&self, state: &SharedState, pool: &Pool) -> Arc<Catalog> {
        let home = self.get(state, pool);
        let mut held = self.beside.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some((from, beside)) = held.as_ref() {
            if Arc::ptr_eq(from, &home) {
                return beside.clone();
            }
        }
        let facts = home.titles.iter().map(|title| title.facts.clone()).collect();
        let beside = Arc::new(Catalog::build_with(facts, &Traits::BESIDE));
        *held = Some((home, beside.clone()));
        beside
    }
}

/// One viewer, ready to be ranked for.
pub struct Viewer {
    pub user_id: String,
    pub taste: Taste,
    pub history: HashMap<String, db::Engagement>,
    pub social: HashMap<String, f32>,
    /// How many accounts of the household have played anything.
    pub household: usize,
    /// The library's titles the world is watching this week, the most watched first.
    pub world: Vec<String>,
    pub vectors: HashMap<String, f32>,
    pub salt: u64,
    pub now: i64,
}

pub(super) const VECTOR_SEEDS: usize = 5;
const TREND_DEPTH: usize = 50;
const TREND_SHARE: f32 = 0.7;
const WORLD_SHARE: f32 = 0.5;
const DAY: i64 = 86_400;

impl Viewer {
    #[tracing::instrument(level = "trace", skip_all, name = "Viewer::read")]
    pub fn read(state: &SharedState, pool: &Pool, catalog: &Catalog, user_id: &str, now: i64) -> Self {
        let played = crate::services::settings::played_percent(&state.settings);
        let history = db::engagements(pool, user_id, played).unwrap_or_else(|e| {
            tracing::warn!(target: "reco", "reading a viewer's history failed: {e:#}");
            HashMap::new()
        });
        let taste = Taste::read(catalog, &history, now);
        let seeds: Vec<String> = taste
            .liked
            .iter()
            .take(VECTOR_SEEDS)
            .map(|(id, _)| id.clone())
            .collect();
        let vectors = state.vectors.nearest_to_any(&seeds);
        let plays = db::household_plays(pool).unwrap_or_default();
        let household = plays
            .iter()
            .map(|(user, _)| user.as_str())
            .collect::<std::collections::HashSet<_>>()
            .len();
        let world: Vec<String> = state
            .home
            .world
            .ranked(state)
            .iter()
            .filter_map(|(show, tmdb)| catalog.by_provider(*show, *tmdb))
            .map(|title| title.facts.id.clone())
            .collect();
        let trending = db::trending_ids(pool, TREND_DEPTH).unwrap_or_default();
        let mut social = rank::cowatched(&plays, user_id);
        for (share, ranked) in [(WORLD_SHARE, world.clone()), (TREND_SHARE, trending)] {
            for (id, score) in rank::by_place(ranked) {
                let held = social.entry(id).or_default();
                *held = held.max(share * score);
            }
        }
        Self {
            user_id: user_id.to_string(),
            taste,
            history,
            social,
            household,
            world,
            vectors,
            salt: rank::salt(user_id, now.div_euclid(DAY)),
            now,
        }
    }

    pub fn signals(&self) -> Signals<'_> {
        Signals {
            taste: &self.taste,
            vectors: &self.vectors,
            social: &self.social,
            now: self.now,
            salt: self.salt,
            weights: Weights::HOME,
        }
    }
}

#[cfg(test)]
mod tests;
