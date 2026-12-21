//! The homes held for viewers, and the sections held for their films and
//! series pages, built again once the catalogue settles after a change, so the
//! next visit finds them ready instead of building them.

use std::sync::PoisonError;
use std::time::Duration;

use tokio::task::JoinHandle;

use crate::services::jobs::now_ms;
use crate::services::settle::{self, Follow};
use crate::state::SharedState;

use super::{Key, Shelf, KEPT_FOR_MS};

const QUIET: Duration = Duration::from_secs(60);

/// Watch the catalogue for as long as the server runs and, once it has not
/// moved for a minute after a change, build every home and every page's
/// sections held for a viewer again (job `sections.ahead`). One the viewer's
/// own activity or the settings moved is built again too; one that nothing
/// moved is left as it is.
pub fn keep_homes_ahead(state: SharedState) -> JoinHandle<()> {
    settle::after_settling(state, QUIET, FOLLOW)
}

const FOLLOW: Follow = Follow {
    job: "sections.ahead",
    version: |state| state.events.catalog_version(),
    pass: rebuild_held,
};

fn rebuild_held(state: &SharedState) {
    let now = now_ms();
    for (key, _) in state.home.sections.held_keys(now) {
        super::home(state, &state.db, &key.locale, &key.user_id);
    }
    let bands = state.home.bands.held_keys(now);
    for ask in bands.iter().filter_map(|(key, day)| key.band_ask(*day)) {
        super::bands(state, &state.db, ask);
    }
}

impl<V> Shelf<V> {
    fn held_keys(&self, now_ms: i64) -> Vec<(Key, i64)> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.iter()
            .filter(|(_, entry)| now_ms - entry.stamp.at_ms < KEPT_FOR_MS)
            .map(|(key, entry)| (key.clone(), entry.stamp.inputs.day))
            .collect()
    }
}

#[cfg(test)]
mod tests;
