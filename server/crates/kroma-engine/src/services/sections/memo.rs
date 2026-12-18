//! Each viewer's generated home and hero, remembered between requests. An entry
//! is served as it is while everything it was built from reads the same, for
//! ten minutes, which bounds what no stamp sees (trending decaying with the
//! clock, an embedder coming up). Past that, or once only what may lag a visit
//! moved (the household's plays, the title vectors, the time of day), it is
//! still served while a fresh one builds behind it. What the viewer did, the
//! catalogue and the settings always build afresh before answering, unless
//! [`keep_homes_ahead`] built it again first once the catalogue settled. The
//! titles a hero is picked from depend on the catalogue alone, so they are read
//! once for every viewer.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use anyhow::Result;
use time::OffsetDateTime;

use crate::db::{self, HeroCandidate, HomeActivity, Pool};
use crate::model::{Section, SectionItem, WatchThresholds};
use crate::services::jobs::now_ms;
use crate::services::settings;
use crate::state::SharedState;

use super::context::PartOfDay;
use super::{featured, BandAsk};

mod ahead;
mod behind;
mod candidates;
mod miss;
mod phrases;

pub use ahead::keep_homes_ahead;
use behind::Recipe;
use candidates::Slot;
use miss::Miss;
use phrases::Phrases;

pub(super) use candidates::hero_candidates;

const FRESH_FOR_MS: i64 = 10 * 60_000;
const KEPT_FOR_MS: i64 = 2 * DAY_MS;
const DAY_MS: i64 = 86_400_000;

#[derive(Debug, Clone, PartialEq, Eq)]
struct Inputs {
    catalog: u64,
    activity: HomeActivity,
    moved: u64,
    day: i64,
    part_of_day: PartOfDay,
    show_recent: bool,
    thresholds: WatchThresholds,
}

impl Inputs {
    fn read(state: &SharedState, pool: &Pool, user_id: &str, now_ms: i64) -> Result<Self> {
        let hour = OffsetDateTime::from_unix_timestamp(now_ms.div_euclid(1000))?.hour();
        Ok(Self {
            catalog: state.events.catalog_version(),
            activity: db::home_activity(pool, user_id)?,
            moved: state.home.moves.of(user_id),
            day: now_ms.div_euclid(DAY_MS),
            part_of_day: PartOfDay::at(hour),
            show_recent: state.settings.get_bool("showRecentHome", true),
            thresholds: settings::watch_thresholds(&state.settings),
        })
    }

    fn alike_but_for_what_may_lag(&self, other: &Self) -> bool {
        let mut lagged = other.clone();
        lagged.activity.plays.clone_from(&self.activity.plays);
        lagged.activity.vectors.clone_from(&self.activity.vectors);
        (lagged.day, lagged.part_of_day) = (self.day, self.part_of_day);
        lagged == *self
    }
}

#[derive(Debug, Clone)]
struct Stamp {
    inputs: Inputs,
    at_ms: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
struct Key {
    user_id: String,
    locale: String,
    scope: String,
}

impl Key {
    fn new(user_id: &str, locale: &str) -> Self {
        Self {
            user_id: user_id.to_string(),
            locale: locale.to_string(),
            scope: String::new(),
        }
    }
}

struct Held<V> {
    stamp: Stamp,
    value: V,
    refreshing_since: Option<i64>,
}

enum Recalled<V> {
    Fresh(V),
    Stale(V),
    Missing(Miss),
}

struct Shelf<V> {
    held: Mutex<HashMap<Key, Held<V>>>,
}

impl<V> Default for Shelf<V> {
    fn default() -> Self {
        Self {
            held: Mutex::default(),
        }
    }
}

impl<V: Clone> Shelf<V> {
    fn recall(&self, key: &Key, stamp: &Stamp) -> Recalled<V> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(h) = held
            .get(key)
            .filter(|h| stamp.at_ms - h.stamp.at_ms < KEPT_FOR_MS)
        else {
            return Recalled::Missing(Miss::Unheld);
        };
        if !h.stamp.inputs.alike_but_for_what_may_lag(&stamp.inputs) {
            return Recalled::Missing(Miss::between(&h.stamp.inputs, &stamp.inputs));
        }
        if h.stamp.inputs == stamp.inputs && stamp.at_ms - h.stamp.at_ms < FRESH_FOR_MS {
            Recalled::Fresh(h.value.clone())
        } else {
            Recalled::Stale(h.value.clone())
        }
    }

    fn keep(&self, key: Key, stamp: Stamp, value: V) {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.retain(|_, h| stamp.at_ms - h.stamp.at_ms < KEPT_FOR_MS);
        held.insert(
            key,
            Held {
                stamp,
                value,
                refreshing_since: None,
            },
        );
    }
}

/// The remembered homes and heroes, one per viewer and locale, and the hero
/// candidates every viewer shares. Entries are held before any library grant
/// is applied, so the caller filters every answer for the viewer asking.
#[derive(Default)]
pub struct HomeMemo {
    sections: Shelf<Arc<Vec<Section>>>,
    moves: Moves,
    hero: Shelf<SectionItem>,
    bands: Shelf<Arc<Vec<Section>>>,
    candidates: Slot<Arc<Vec<HeroCandidate>>>,
    pub(super) catalog: crate::services::reco::CatalogMemo,
    pub(crate) world: super::world::WorldTrending,
    pub(super) phrases: Phrases,
    pub(super) noted: super::shown::Noted,
}

impl HomeMemo {
    /// Has every remembered home and hero of `user_id` built again on the next
    /// visit. For a write the stamps of [`HomeActivity`] cannot see: a row
    /// rewritten with an older time keeps its table's count and newest time.
    pub fn moved(&self, user_id: &str) {
        let mut moves = self.moves.0.lock().unwrap_or_else(PoisonError::into_inner);
        *moves.entry(user_id.to_string()).or_default() += 1;
    }
}

#[cfg(test)]
impl HomeMemo {
    pub(super) fn holds_home(&self, user_id: &str, locale: &str) -> bool {
        let held = self.sections.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.contains_key(&Key::new(user_id, locale))
    }
}

#[derive(Default)]
struct Moves(Mutex<HashMap<String, u64>>);

impl Moves {
    fn of(&self, user_id: &str) -> u64 {
        let moves = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        moves.get(user_id).copied().unwrap_or_default()
    }
}

/// [`super::build_home`] for `user_id`, reused while nothing it reads has moved.
#[tracing::instrument(level = "trace", skip_all, name = "home_memo")]
pub fn home(state: &SharedState, pool: &Pool, locale: &str, user_id: &str) -> Arc<Vec<Section>> {
    let recipe = Recipe::new(|memo| &memo.sections, Key::new(user_id, locale), built_home);
    remember(state, pool, recipe).unwrap_or_default()
}

fn built_home(state: &SharedState, pool: &Pool, key: &Key) -> Option<Arc<Vec<Section>>> {
    Some(Arc::new(super::build_home(
        state,
        pool,
        &key.locale,
        &key.user_id,
    )))
}

/// [`featured::pick`] for `user_id`, reused like [`home`]. An empty answer is
/// never remembered, so a catalogue that comes up is seen at once.
#[tracing::instrument(level = "trace", skip_all, name = "hero_memo")]
pub fn hero(state: &SharedState, pool: &Pool, locale: &str, user_id: &str) -> Option<SectionItem> {
    let recipe = Recipe::new(
        |memo| &memo.hero,
        Key::new(user_id, locale),
        |state, pool, key| featured::pick(state, pool, &key.locale, &key.user_id),
    );
    remember(state, pool, recipe)
}

/// [`super::build_bands`] for one viewer, page, order and day, reused like
/// [`home`]. A page with no section is remembered too, so a thin catalogue is
/// not ranked on every visit.
#[tracing::instrument(level = "trace", skip_all, name = "bands_memo")]
pub fn bands(state: &SharedState, pool: &Pool, ask: BandAsk) -> Arc<Vec<Section>> {
    let (browse, sort, day) = (ask.browse, ask.sort, ask.day);
    let scope = format!("{browse:?}:{sort:?}:{day}");
    let key = Key {
        scope,
        ..Key::new(ask.user_id, ask.locale)
    };
    let recipe = Recipe::new(
        |memo| &memo.bands,
        key,
        move |state, pool, key| {
            let ask = BandAsk {
                user_id: &key.user_id,
                locale: &key.locale,
                browse,
                sort,
                day,
            };
            Some(Arc::new(super::build_bands(state, pool, ask)))
        },
    );
    remember(state, pool, recipe).unwrap_or_default()
}

// A stamp that cannot be read builds afresh rather than trusting an old entry.
fn remember<V, B>(state: &SharedState, pool: &Pool, recipe: Recipe<V, B>) -> Option<V>
where
    V: Clone + Send + 'static,
    B: FnOnce(&SharedState, &Pool, &Key) -> Option<V> + Send + 'static,
{
    let now = now_ms();
    let inputs = match Inputs::read(state, pool, &recipe.key.user_id, now) {
        Ok(inputs) => inputs,
        Err(e) => {
            tracing::warn!(target: "sections", "reading the home's stamp failed: {e:#}");
            return (recipe.build)(state, pool, &recipe.key);
        }
    };
    let stamp = Stamp { inputs, at_ms: now };
    match recipe.shelf(state).recall(&recipe.key, &stamp) {
        Recalled::Fresh(value) => Some(value),
        Recalled::Stale(value) => {
            recipe.build_behind(state, pool, stamp);
            Some(value)
        }
        Recalled::Missing(miss) => miss.built(|| recipe.build_and_keep(state, pool, stamp)),
    }
}

#[cfg(test)]
mod store_tests;
#[cfg(test)]
mod tests;
