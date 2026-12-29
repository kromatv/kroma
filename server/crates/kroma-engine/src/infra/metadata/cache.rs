//! Process-wide, in-memory result cache for resolved TMDB metadata.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};

use crate::domain::metadata::Metadata;

/// Process-wide, in-memory result cache keyed by (target, title, year, lang).
/// A cached `None` means "looked up, no match" so misses aren't retried every
/// request. Lives in [`crate::state::AppState`].
#[derive(Default)]
pub struct Cache(Mutex<HashMap<String, Option<Metadata>>>);

impl Cache {
    pub fn new() -> Self {
        Self(Mutex::new(HashMap::new()))
    }
    pub(super) fn get(&self, key: &str) -> Option<Option<Metadata>> {
        self.held().get(key).cloned()
    }
    pub(super) fn put(&self, key: String, value: Option<Metadata>) {
        self.held().insert(key, value);
    }
    /// Drop every cached lookup so subsequent resolves re-hit TMDB. Used by the
    /// admin "reset metadata" action.
    pub fn clear(&self) {
        self.held().clear();
    }
    fn held(&self) -> MutexGuard<'_, HashMap<String, Option<Metadata>>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
