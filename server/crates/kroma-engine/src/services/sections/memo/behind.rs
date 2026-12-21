//! Building an entry again on a thread of its own, while the caller is served
//! the one held.

use std::sync::{Arc, PoisonError};
use std::thread::{self, JoinHandle};

use crate::db::Pool;
use crate::state::SharedState;

use super::{Held, HomeMemo, Inputs, Key, Shelf, Stamp};

const CLAIMED_FOR_MS: i64 = 2 * 60_000;

pub(super) struct Recipe<V, B> {
    shelf: fn(&HomeMemo) -> &Shelf<V>,
    pub(super) key: Key,
    pub(super) build: B,
    pub(super) day: Option<i64>,
}

impl<V, B> Recipe<V, B>
where
    V: Clone + Send + 'static,
    B: FnOnce(&SharedState, &Pool, &Key) -> Option<V> + Send + 'static,
{
    pub(super) fn new(shelf: fn(&HomeMemo) -> &Shelf<V>, key: Key, build: B) -> Self {
        Self {
            shelf,
            key,
            build,
            day: None,
        }
    }

    pub(super) fn dated(&self, inputs: Inputs) -> Inputs {
        Inputs {
            day: self.day.unwrap_or(inputs.day),
            ..inputs
        }
    }

    pub(super) fn shelf<'a>(&self, state: &'a SharedState) -> &'a Shelf<V> {
        (self.shelf)(&state.home)
    }

    pub(super) fn build_and_keep(
        self,
        state: &SharedState,
        pool: &Pool,
        stamp: Stamp,
    ) -> Option<V> {
        let Self {
            shelf, key, build, ..
        } = self;
        let value = build(state, pool, &key)?;
        shelf(&state.home).keep(key, stamp, value.clone());
        Some(value)
    }

    pub(super) fn build_behind(
        self,
        state: &SharedState,
        pool: &Pool,
        stamp: Stamp,
    ) -> Option<JoinHandle<()>> {
        if !self.shelf(state).claim(&self.key, stamp.at_ms) {
            return None;
        }
        let (state, pool) = (Arc::clone(state), Arc::clone(pool));
        let work = move || {
            kroma_perf::job("sections.refresh", || {
                self.build_and_keep(&state, &pool, stamp)
            });
        };
        thread::Builder::new()
            .name("kroma-home".into())
            .spawn(work)
            .inspect_err(
                |e| tracing::warn!(target: "sections", "the home could not be built behind: {e}"),
            )
            .ok()
    }
}

impl<V> Shelf<V> {
    pub(super) fn claim(&self, key: &Key, now_ms: i64) -> bool {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(entry) = held.get_mut(key).filter(|h| unclaimed(h, now_ms)) else {
            return false;
        };
        entry.refreshing_since = Some(now_ms);
        true
    }
}

fn unclaimed<V>(held: &Held<V>, now_ms: i64) -> bool {
    held.refreshing_since
        .is_none_or(|since| now_ms - since >= CLAIMED_FOR_MS)
}

#[cfg(test)]
mod tests;
