//! The homes held for viewers, their heroes, the films offered to them, and the
//! sections held for their films and series pages, built again once what moved
//! them settles, so the next visit finds them ready instead of building them.

use std::sync::PoisonError;
use std::time::Duration;

use crate::services::jobs::now_ms;
use crate::services::settle::{self, Follow};
use crate::state::SharedState;

use super::{Key, Shelf, KEPT_FOR_MS};

const CATALOGUE_QUIET: Duration = Duration::from_secs(60);
const CHOICES_QUIET: Duration = Duration::from_secs(1);

/// Watch the catalogue and what viewers choose for as long as the server runs.
/// Once the catalogue has not moved for a minute after a change, everything
/// held for every viewer is built again (job `sections.ahead`). Once nobody has
/// chosen anything for a second, everything held for those who did is (job
/// `sections.after_choosing`). What nothing moved is left as it is.
pub fn keep_homes_ahead(state: SharedState) {
    settle::after_settling(state.clone(), CATALOGUE_QUIET, CATALOGUE);
    settle::after_settling(state, CHOICES_QUIET, CHOICES);
}

const CATALOGUE: Follow = Follow {
    job: "sections.ahead",
    version: |state| state.events.catalog_version(),
    pass: |state| rebuild_held(state, |_| true),
};

const CHOICES: Follow = Follow {
    job: "sections.after_choosing",
    version: |state| state.home.moves.total(),
    pass: rebuild_chosen,
};

fn rebuild_chosen(state: &SharedState) {
    let chose = state.home.moves.take_waiting();
    rebuild_held(state, |key| chose.contains(&key.user_id));
}

fn rebuild_held(state: &SharedState, whose: impl Fn(&Key) -> bool) {
    let now = now_ms();
    for (key, _) in state.home.sections.held_keys(now, &whose) {
        super::home(state, &state.db, &key.locale, &key.user_id);
    }
    for (key, _) in state.home.hero.held_keys(now, &whose) {
        super::hero(state, &state.db, &key.locale, &key.user_id);
    }
    for (key, _) in state.home.for_you.held_keys(now, &whose) {
        super::for_you(state, &state.db, &key.user_id);
    }
    let bands = state.home.bands.held_keys(now, &whose);
    for ask in bands.iter().filter_map(|(key, day)| key.band_ask(*day)) {
        super::bands(state, &state.db, ask);
    }
}

impl<V> Shelf<V> {
    fn held_keys(&self, now_ms: i64, whose: impl Fn(&Key) -> bool) -> Vec<(Key, i64)> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.iter()
            .filter(|(key, entry)| now_ms - entry.stamp.at_ms < KEPT_FOR_MS && whose(key))
            .map(|(key, entry)| (key.clone(), entry.stamp.inputs.day))
            .collect()
    }
}

#[cfg(test)]
mod tests;
