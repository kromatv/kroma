//! What waits to be written to the daily tallies: a bounded count per key, kept
//! when a write fails.

use std::collections::HashMap;
use std::hash::Hash;
use std::sync::{Mutex, MutexGuard, PoisonError};

const MAX_WAITING: usize = 10_000;

#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub(super) struct Tally {
    pub(super) count: i64,
    pub(super) bytes_in: i64,
    pub(super) bytes_out: i64,
    pub(super) last_at: i64,
}

impl Tally {
    pub(super) fn one(bytes_in: u64, bytes_out: u64, at_ms: i64) -> Self {
        Self {
            count: 1,
            bytes_in: i64::try_from(bytes_in).unwrap_or(i64::MAX),
            bytes_out: i64::try_from(bytes_out).unwrap_or(i64::MAX),
            last_at: at_ms,
        }
    }

    fn merge(&mut self, delta: Self) {
        self.count += delta.count;
        self.bytes_in = self.bytes_in.saturating_add(delta.bytes_in);
        self.bytes_out = self.bytes_out.saturating_add(delta.bytes_out);
        self.last_at = self.last_at.max(delta.last_at);
    }
}

pub(super) struct Tallies<K>(Mutex<HashMap<K, Tally>>);

impl<K> Default for Tallies<K> {
    fn default() -> Self {
        Self(Mutex::default())
    }
}

impl<K: Eq + Hash> Tallies<K> {
    pub(super) fn add(&self, key: K, delta: Tally) {
        let mut waiting = self.waiting();
        if waiting.len() < MAX_WAITING || waiting.contains_key(&key) {
            waiting.entry(key).or_default().merge(delta);
        }
    }

    /// Hands `write` what was gathered since the last call. A failed write keeps
    /// it for the next one.
    pub(super) fn flush<T, E>(
        &self,
        write: impl FnOnce(&HashMap<K, Tally>) -> Result<T, E>,
    ) -> Result<T, E> {
        let taken = std::mem::take(&mut *self.waiting());
        let written = write(&taken);
        if written.is_err() {
            let mut waiting = self.waiting();
            for (key, tally) in taken {
                waiting.entry(key).or_default().merge(tally);
            }
        }
        written
    }

    pub(super) fn waiting(&self) -> MutexGuard<'_, HashMap<K, Tally>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_failed_write_keeps_the_tallies_for_the_next_one() {
        let tallies = Tallies::default();
        tallies.add("a", Tally::one(1, 2, 9));

        let failed: Result<(), &str> = tallies.flush(|_| Err("the disk is full"));
        tallies.add("a", Tally::one(1, 2, 3));
        let written: Result<Tally, &str> = tallies.flush(|taken| Ok(taken["a"]));

        let twice = Tally {
            count: 2,
            bytes_in: 2,
            bytes_out: 4,
            last_at: 9,
        };
        assert_eq!(failed, Err("the disk is full"));
        assert_eq!(written, Ok(twice));
        assert!(tallies.waiting().is_empty());
    }

    #[test]
    fn a_full_list_counts_the_keys_it_holds_and_takes_no_other() {
        let tallies = Tallies::default();
        for key in 0..=MAX_WAITING {
            tallies.add(key, Tally::one(0, 0, 0));
        }

        tallies.add(0, Tally::one(0, 0, 0));

        assert_eq!(tallies.waiting().len(), MAX_WAITING);
        assert_eq!(tallies.waiting()[&0].count, 2);
    }
}
