//! Each viewer's generated home and hero, remembered between requests. An entry
//! is served as it is while everything it was built from reads the same, for
//! ten minutes, which bounds what no stamp sees (trending decaying with the
//! clock, an embedder coming up). Past that, or once only what may lag a visit
//! moved (the household's plays, the title vectors, the time of day), it is
//! still served while a fresh one builds behind it. So is one the viewer
//! watched something past, without what they have begun since. What they chose,
//! the catalogue and the settings always build afresh before answering, unless
//! [`keep_homes_ahead`] built it again first once the catalogue settled. The
//! titles a hero is picked from depend on the catalogue alone, so they are read
//! once for every viewer.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use crate::db::{HeroCandidate, Pool};
use crate::model::SectionItem;
use crate::services::jobs::now_ms;
use crate::state::SharedState;

use super::{featured, BandAsk, Browse, BrowseSort, Served};

mod aged;
mod ahead;
mod behind;
mod candidates;
mod caught_up;
mod for_you;
mod inputs;
mod miss;
mod moves;
mod phrases;

pub use ahead::keep_homes_ahead;
pub use for_you::for_you;
use behind::Recipe;
use candidates::Slot;
use caught_up::{CatchUp, Stale};
use inputs::{Activity, Inputs};
use miss::Miss;
use moves::Moves;
use phrases::Phrases;
pub use phrases::SAID_KEY;

pub(super) use candidates::hero_candidates;

const FRESH_FOR_MS: i64 = 10 * 60_000;
const KEPT_FOR_MS: i64 = 2 * DAY_MS;
const DAY_MS: i64 = 86_400_000;

#[derive(Debug, Clone)]
struct Stamp {
    inputs: Inputs,
    at_ms: i64,
}

#[derive(Debug, Clone, PartialEq, Eq, Hash)]
struct Key {
    user_id: String,
    locale: String,
    band: Option<(Browse, BrowseSort)>,
}

impl Key {
    fn new(user_id: &str, locale: &str) -> Self {
        Self {
            user_id: user_id.to_string(),
            locale: locale.to_string(),
            band: None,
        }
    }

    fn band_ask(&self, day: i64) -> Option<BandAsk<'_>> {
        self.band.map(|(browse, sort)| BandAsk {
            user_id: &self.user_id,
            locale: &self.locale,
            browse,
            sort,
            day,
        })
    }
}

struct Held<V> {
    stamp: Stamp,
    value: V,
    refreshing_since: Option<i64>,
}

enum Recalled<V> {
    Fresh(V),
    Stale(Stale<V>),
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
        let (built_from, now) = (&h.stamp.inputs, &stamp.inputs);
        if !built_from.alike_but_for_what_may_lag(now) {
            return Recalled::Missing(Miss::between(built_from, now));
        }
        let value = h.value.clone();
        if built_from == now && stamp.at_ms - h.stamp.at_ms < FRESH_FOR_MS {
            return Recalled::Fresh(value);
        }
        let watched_past = (!built_from.watched_as(now)).then(|| Box::new(built_from.clone()));
        Recalled::Stale(Stale { value, watched_past })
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
pub struct HomeMemo {
    sections: Shelf<Arc<Served>>,
    activity: Activity,
    moves: Moves,
    hero: Shelf<SectionItem>,
    bands: Shelf<Arc<Served>>,
    for_you: Shelf<Arc<Vec<String>>>,
    candidates: Slot<Arc<Vec<HeroCandidate>>>,
    pub(in crate::services) catalog: crate::services::reco::CatalogMemo,
    pub(in crate::services) learnt: crate::services::reco::LearntMemo,
    pub(crate) world: super::world::WorldTrending,
    pub(super) phrases: Phrases,
    pub(super) noted: super::shown::Noted,
    pub(super) worn: super::worn::Worn,
    /// The clock of each viewer, which their home follows.
    pub clocks: super::Clocks,
}

impl HomeMemo {
    /// Nothing remembered yet. Each viewer's activity stamp is read from
    /// `pool` once, then again only after a write to its tables through it.
    pub fn new(pool: &Pool) -> Self {
        Self {
            sections: Shelf::default(),
            activity: Activity::new(pool),
            moves: Moves::default(),
            hero: Shelf::default(),
            bands: Shelf::default(),
            for_you: Shelf::default(),
            candidates: Slot::default(),
            catalog: Default::default(),
            learnt: Default::default(),
            world: Default::default(),
            phrases: Phrases::default(),
            noted: Default::default(),
            worn: Default::default(),
            clocks: Default::default(),
        }
    }

    /// Has everything remembered for `user_id` built again before it is served,
    /// ahead of their next visit when [`keep_homes_ahead`] gets there first. For
    /// what they chose (a reaction, their list), and for a write the stamps of
    /// [`HomeActivity`] cannot see: a row rewritten with an older time keeps its
    /// table's count and newest time.
    pub fn moved(&self, user_id: &str) {
        self.moves.add(user_id);
    }
}

#[cfg(test)]
impl HomeMemo {
    pub(super) fn holds_home(&self, user_id: &str, locale: &str) -> bool {
        let held = self.sections.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.contains_key(&Key::new(user_id, locale))
    }

    pub(super) fn bands_day(&self, user_id: &str, locale: &str, browse: Browse) -> Option<i64> {
        let held = self.bands.held.lock().unwrap_or_else(PoisonError::into_inner);
        let key = Key {
            band: Some((browse, BrowseSort::default())),
            ..Key::new(user_id, locale)
        };
        held.get(&key).map(|bands| bands.stamp.inputs.day)
    }
}

/// [`super::build_home`] for `user_id`, reused while nothing it reads has moved.
#[tracing::instrument(level = "trace", skip_all, name = "home_memo")]
pub fn home(state: &SharedState, pool: &Pool, locale: &str, user_id: &str) -> Arc<Served> {
    let recipe = Recipe::new(|memo| &memo.sections, Key::new(user_id, locale), built_home);
    remember(state, pool, recipe).unwrap_or_default()
}

fn built_home(state: &SharedState, pool: &Pool, key: &Key) -> Option<Arc<Served>> {
    let sections = super::build_home(state, pool, &key.locale, &key.user_id);
    Some(Arc::new(sections.into()))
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

/// [`super::build_bands`] for one viewer, page and order, reused like
/// [`home`]. A page with no section is remembered too, so a thin catalogue is
/// not ranked on every visit. The sections held for another of the viewer's
/// days are served while that day's build behind them, as a home is on a new
/// day.
#[tracing::instrument(level = "trace", skip_all, name = "bands_memo")]
pub fn bands(state: &SharedState, pool: &Pool, ask: BandAsk) -> Arc<Served> {
    let day = ask.day;
    let key = Key {
        band: Some((ask.browse, ask.sort)),
        ..Key::new(ask.user_id, ask.locale)
    };
    let mut recipe = Recipe::new(
        |memo| &memo.bands,
        key,
        move |state, pool, key| {
            let ask = key.band_ask(day)?;
            Some(Arc::new(super::build_bands(state, pool, ask).into()))
        },
    );
    recipe.day = Some(day);
    remember(state, pool, recipe).unwrap_or_default()
}

// A stamp that cannot be read builds afresh rather than trusting an old entry.
fn remember<V, B>(state: &SharedState, pool: &Pool, recipe: Recipe<V, B>) -> Option<V>
where
    V: CatchUp + Clone + Send + 'static,
    B: FnOnce(&SharedState, &Pool, &Key) -> Option<V> + Send + 'static,
{
    let now = now_ms();
    let inputs = match Inputs::read(state, &recipe.key.user_id, now) {
        Ok(inputs) => recipe.dated(inputs),
        Err(e) => {
            tracing::warn!(target: "sections", "reading the home's stamp failed: {e:#}");
            return (recipe.build)(state, pool, &recipe.key);
        }
    };
    let stamp = Stamp { inputs, at_ms: now };
    let miss = match recipe.shelf(state).recall(&recipe.key, &stamp) {
        Recalled::Fresh(value) => return Some(value),
        Recalled::Stale(held) => match held.caught_up(pool, &recipe.key.user_id) {
            Some(value) => {
                recipe.build_behind(state, pool, stamp);
                return Some(value);
            }
            None => Miss::Watching,
        },
        Recalled::Missing(miss) => miss,
    };
    miss.built(|| recipe.build_and_keep(state, pool, stamp))
}

#[cfg(test)]
mod band_tests;
#[cfg(test)]
mod store_tests;
#[cfg(test)]
mod tests;
