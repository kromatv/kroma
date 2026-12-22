//! What viewers did to their homes that no stamp of theirs sees, counted, and
//! who did something since their homes were last built ahead of a visit.

use std::collections::{HashMap, HashSet};
use std::mem;
use std::sync::{Mutex, MutexGuard, PoisonError};

#[derive(Default)]
pub(super) struct Moves(Mutex<Moved>);

#[derive(Default)]
struct Moved {
    times: HashMap<String, u64>,
    waiting: HashSet<String>,
}

impl Moves {
    pub(super) fn add(&self, user_id: &str) {
        let mut moved = self.moved();
        *moved.times.entry(user_id.to_string()).or_default() += 1;
        moved.waiting.insert(user_id.to_string());
    }

    pub(super) fn of(&self, user_id: &str) -> u64 {
        self.moved().times.get(user_id).copied().unwrap_or_default()
    }

    pub(super) fn total(&self) -> u64 {
        self.moved().times.values().sum()
    }

    pub(super) fn take_waiting(&self) -> HashSet<String> {
        mem::take(&mut self.moved().waiting)
    }

    fn moved(&self) -> MutexGuard<'_, Moved> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
