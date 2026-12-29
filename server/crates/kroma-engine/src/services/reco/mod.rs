//! The recommender: every title as a set of features, one viewer's taste read
//! off what they watched, and the ranking that puts the two together. Nothing
//! here needs a module: an embedder sharpens the ranking when one answers and
//! is not missed when none does.

mod appeal;
pub mod beside;
pub mod catalog;
pub mod evaluate;
pub mod genre;
pub mod history;
pub mod learn;
pub mod order;
pub mod rank;
pub mod replay;
pub mod scale;
mod season;
mod similar;
pub mod taste;

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, Mutex, PoisonError};

use crate::db::{self, Pool};
use crate::state::SharedState;

pub use appeal::{spelled, Appeal};
pub use beside::{Nearness, Seed};
pub use learn::{Learnt, LearntMemo, Lessons};
pub use catalog::{Catalog, Feature, Title, Traits};
pub use history::{Histories, History};
pub use order::RowOrder;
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
            state.listings.totals.counts(pool).unwrap_or_default(),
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
    pub history: History,
    pub social: HashMap<String, f32>,
    /// What the rest of the household watched, on 0..1, and what everybody
    /// watches these days: `social` is the higher of the two.
    pub kin: HashMap<String, f32>,
    pub trending: HashMap<String, f32>,
    /// How the ranking that learns reads them, `None` while the home ranks with
    /// its own weights.
    pub learnt: Option<Learnt>,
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

impl Viewer {
    #[tracing::instrument(level = "trace", skip_all, name = "Viewer::read")]
    pub fn read(state: &SharedState, pool: &Pool, catalog: &Catalog, user_id: &str, now: i64) -> Self {
        let played = crate::services::settings::played_percent(&state.settings);
        let history = state.listings.histories.of(pool, &(user_id.to_string(), played)).unwrap_or_else(|e| {
            tracing::warn!(target: "reco", "reading a viewer's history failed: {e:#}");
            History::new()
        });
        let taste = Taste::read(catalog, &history, now);
        let seeds: Vec<String> = taste.liked.iter().take(VECTOR_SEEDS).map(|(id, _)| id.clone()).collect();
        let plays = db::household_plays(pool).unwrap_or_default();
        let world = world_of(state, catalog);
        let kin = rank::cowatched(&plays, user_id);
        let trending = trends([(WORLD_SHARE, world.clone()), (TREND_SHARE, trending_ids(pool))]);
        Self {
            user_id: user_id.to_string(),
            social: highest(kin.clone().into_iter().chain(trending.clone())),
            kin,
            trending,
            learnt: Learnt::read(state, pool, (user_id, &history, now)),
            household: plays.iter().map(|(user, _)| user).collect::<HashSet<_>>().len(),
            world,
            vectors: state.vectors.nearest_to_any(&seeds),
            salt: rank::salt(user_id, state.home.clocks.day(user_id, now)),
            taste,
            history,
            now,
        }
    }

    /// `pool` scored for this viewer, the best first: by what the server learnt
    /// from its viewers' choices where that ranks better than the home's own
    /// weights, by those otherwise.
    pub fn rank<'a>(&self, pool: impl IntoIterator<Item = &'a Title>) -> Vec<Scored<'a>> {
        match &self.learnt {
            Some(learnt) => learnt.rank(self, pool.into_iter().collect()),
            None => rank::rank(&self.signals(), pool),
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

fn world_of(state: &SharedState, catalog: &Catalog) -> Vec<String> {
    let ranked = state.home.world.ranked(state);
    let held = ranked.iter().filter_map(|(show, tmdb)| catalog.by_provider(*show, *tmdb));
    held.map(|title| title.facts.id.clone()).collect()
}

fn trending_ids(pool: &Pool) -> Vec<String> {
    db::trending_ids(pool, TREND_DEPTH).unwrap_or_default()
}

fn trends(rankings: [(f32, Vec<String>); 2]) -> HashMap<String, f32> {
    highest(
        rankings
            .into_iter()
            .flat_map(|(share, ranked)| rank::by_place(ranked).map(move |(id, score)| (id, share * score))),
    )
}

fn highest(scores: impl IntoIterator<Item = (String, f32)>) -> HashMap<String, f32> {
    let mut held: HashMap<String, f32> = HashMap::new();
    for (id, score) in scores {
        let highest = held.entry(id).or_default();
        *highest = highest.max(score);
    }
    held
}

#[cfg(test)]
mod tests;
