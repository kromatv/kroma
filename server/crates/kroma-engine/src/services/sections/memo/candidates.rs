//! The titles a hero is picked from, which depend on the catalogue alone, so
//! one read serves every viewer.

use std::sync::{Arc, Mutex, PoisonError};

use crate::db::HeroCandidate;
use crate::services::jobs::now_ms;
use crate::state::SharedState;

// Every write that changes a candidate is announced on the bus; the hour only
// bounds one that is not.
pub(super) const CANDIDATES_FRESH_FOR_MS: i64 = 60 * 60_000;

#[derive(Default)]
pub(super) struct Slot<V> {
    held: Mutex<Option<(u64, i64, V)>>,
}

impl<V: Clone> Slot<V> {
    pub(super) fn recall(&self, catalog: u64, now_ms: i64) -> Option<V> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.as_ref()
            .filter(|(at, built_at_ms, _)| {
                *at == catalog && now_ms - built_at_ms < CANDIDATES_FRESH_FOR_MS
            })
            .map(|(_, _, value)| value.clone())
    }

    pub(super) fn keep(&self, catalog: u64, now_ms: i64, value: V) {
        *self.held.lock().unwrap_or_else(PoisonError::into_inner) = Some((catalog, now_ms, value));
    }
}

// An empty catalogue is read again every time, so the first scan is seen at once.
pub(in crate::services::sections) fn hero_candidates(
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
