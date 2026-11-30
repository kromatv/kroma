//! Each viewer's generated home and hero, remembered between requests. An entry
//! is served only while everything it was built from reads the same, and for
//! ten minutes at most, which bounds what no stamp sees (trending decaying with
//! the clock, an embedder coming up). The titles a hero is picked from depend on
//! the catalogue alone, so they are read once for every viewer.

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

mod phrases;

use phrases::Phrases;

const FRESH_FOR_MS: i64 = 10 * 60_000;
// Every write that changes a candidate is announced on the bus; the hour only
// bounds one that is not.
const CANDIDATES_FRESH_FOR_MS: i64 = 60 * 60_000;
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
    inputs: Inputs,
    built_at_ms: i64,
    value: V,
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
    fn recall(&self, key: &Key, inputs: &Inputs, now_ms: i64) -> Option<V> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.get(key)
            .filter(|h| &h.inputs == inputs && now_ms - h.built_at_ms < FRESH_FOR_MS)
            .map(|h| h.value.clone())
    }

    fn keep(&self, key: Key, inputs: Inputs, now_ms: i64, value: V) {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.retain(|_, h| now_ms - h.built_at_ms < FRESH_FOR_MS);
        held.insert(
            key,
            Held {
                inputs,
                built_at_ms: now_ms,
                value,
            },
        );
    }
}

struct Slot<V> {
    held: Mutex<Option<(u64, i64, V)>>,
}

impl<V> Default for Slot<V> {
    fn default() -> Self {
        Self {
            held: Mutex::default(),
        }
    }
}

impl<V: Clone> Slot<V> {
    fn recall(&self, catalog: u64, now_ms: i64) -> Option<V> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.as_ref()
            .filter(|(at, built_at_ms, _)| {
                *at == catalog && now_ms - built_at_ms < CANDIDATES_FRESH_FOR_MS
            })
            .map(|(_, _, value)| value.clone())
    }

    fn keep(&self, catalog: u64, now_ms: i64, value: V) {
        *self.held.lock().unwrap_or_else(PoisonError::into_inner) = Some((catalog, now_ms, value));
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

#[derive(Default)]
struct Moves(Mutex<HashMap<String, u64>>);

impl Moves {
    fn of(&self, user_id: &str) -> u64 {
        let moves = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        moves.get(user_id).copied().unwrap_or_default()
    }
}

// An empty catalogue is read again every time, so the first scan is seen at once.
pub(super) fn hero_candidates(
    state: &SharedState,
    read: impl FnOnce() -> Vec<HeroCandidate>,
) -> Arc<Vec<HeroCandidate>> {
    let catalog = state.events.catalog_version();
    let now = now_ms();
    if let Some(candidates) = state.home.candidates.recall(catalog, now) {
        return candidates;
    }
    let candidates = Arc::new(read());
    if !candidates.is_empty() {
        state
            .home
            .candidates
            .keep(catalog, now, Arc::clone(&candidates));
    }
    candidates
}

/// [`super::build_home`] for `user_id`, reused while nothing it reads has moved.
#[tracing::instrument(level = "trace", skip_all, name = "home_memo")]
pub fn home(state: &SharedState, pool: &Pool, locale: &str, user_id: &str) -> Arc<Vec<Section>> {
    remember(
        &state.home.sections,
        state,
        pool,
        Key::new(user_id, locale),
        || Some(Arc::new(super::build_home(state, pool, locale, user_id))),
    )
    .unwrap_or_default()
}

/// [`featured::pick`] for `user_id`, reused like [`home`]. An empty answer is
/// never remembered, so a catalogue that comes up is seen at once.
#[tracing::instrument(level = "trace", skip_all, name = "hero_memo")]
pub fn hero(state: &SharedState, pool: &Pool, locale: &str, user_id: &str) -> Option<SectionItem> {
    remember(
        &state.home.hero,
        state,
        pool,
        Key::new(user_id, locale),
        || featured::pick(state, pool, locale, user_id),
    )
}

/// [`super::build_bands`] for one viewer, page, order and day, reused like
/// [`home`]. A page with no section is remembered too, so a thin catalogue is
/// not ranked on every visit.
#[tracing::instrument(level = "trace", skip_all, name = "bands_memo")]
pub fn bands(state: &SharedState, pool: &Pool, ask: BandAsk) -> Arc<Vec<Section>> {
    let scope = format!("{:?}:{:?}:{}", ask.browse, ask.sort, ask.day);
    let key = Key { scope, ..Key::new(ask.user_id, ask.locale) };
    remember(&state.home.bands, state, pool, key, || {
        Some(Arc::new(super::build_bands(state, pool, ask)))
    })
    .unwrap_or_default()
}

// A stamp that cannot be read builds afresh rather than trusting an old entry.
fn remember<V: Clone>(
    shelf: &Shelf<V>,
    state: &SharedState,
    pool: &Pool,
    key: Key,
    build: impl FnOnce() -> Option<V>,
) -> Option<V> {
    let now = now_ms();
    let inputs = match Inputs::read(state, pool, &key.user_id, now) {
        Ok(inputs) => inputs,
        Err(e) => {
            tracing::warn!(target: "sections", "reading the home's stamp failed: {e:#}");
            return build();
        }
    };
    if let Some(value) = shelf.recall(&key, &inputs, now) {
        return Some(value);
    }
    let value = build()?;
    shelf.keep(key, inputs, now, value.clone());
    Some(value)
}

#[cfg(test)]
mod store_tests;
#[cfg(test)]
mod tests;
