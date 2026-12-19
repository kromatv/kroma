//! The homes held for viewers, built again once the catalogue settles after a
//! change, so the next visit finds one ready instead of building it.

use std::sync::PoisonError;
use std::time::Duration;

use tokio::task::JoinHandle;

use crate::services::jobs::now_ms;
use crate::services::settle::{self, Follow};
use crate::state::SharedState;

use super::{Key, Shelf, KEPT_FOR_MS};

const QUIET: Duration = Duration::from_secs(60);

/// Watch the catalogue for as long as the server runs and, once it has not
/// moved for a minute after a change, build every home held for a viewer
/// again (job `sections.ahead`). A home the viewer's own activity or the
/// settings moved is built again too; one that nothing moved is left as it is.
pub fn keep_homes_ahead(state: SharedState) -> JoinHandle<()> {
    settle::after_settling(state, QUIET, FOLLOW)
}

const FOLLOW: Follow = Follow {
    job: "sections.ahead",
    version: |state| state.events.catalog_version(),
    pass: rebuild_held,
};

fn rebuild_held(state: &SharedState) {
    for key in state.home.sections.held_keys(now_ms()) {
        super::home(state, &state.db, &key.locale, &key.user_id);
    }
}

impl<V> Shelf<V> {
    fn held_keys(&self, now_ms: i64) -> Vec<Key> {
        let held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        held.iter()
            .filter(|(_, entry)| now_ms - entry.stamp.at_ms < KEPT_FOR_MS)
            .map(|(key, _)| key.clone())
            .collect()
    }
}

#[cfg(test)]
mod tests;
