//! A value read from the database once, and read again only after a table it
//! was read from was written.

use std::collections::HashMap;
use std::hash::Hash;
use std::sync::{Arc, Mutex, PoisonError};

use anyhow::Result;

use crate::db::{Generation, Pool};

/// What `read` last returned, while none of the watched tables moved.
pub struct Watched<T>(WatchedBy<(), T>);

impl<T> Watched<T> {
    /// Held until one of `tables` is written through `pool`. Writes through
    /// another pool go unseen, as [`crate::db::PoolInner::watch`] says.
    pub fn new(pool: &Pool, tables: &[&str]) -> Self {
        Self(WatchedBy::new(pool, tables))
    }

    /// The value held, or `read` again when a watched table moved since. One
    /// caller reads at a time, and the others wait for its answer.
    pub fn get(&self, pool: &Pool, read: impl FnOnce(&Pool) -> Result<T>) -> Result<Arc<T>> {
        self.0.get(pool, (), read)
    }
}

/// A [`Watched`] value for each key, such as each language a listing was asked
/// in. A write to one of the tables drops the value of every key.
pub struct WatchedBy<K, T> {
    changes: Generation,
    held: Mutex<Held<K, T>>,
}

struct Held<K, T> {
    at: u64,
    values: HashMap<K, Arc<T>>,
}

impl<K: Eq + Hash, T> WatchedBy<K, T> {
    /// Held until one of `tables` is written through `pool`, like [`Watched`].
    pub fn new(pool: &Pool, tables: &[&str]) -> Self {
        Self {
            changes: pool.watch(tables),
            held: Mutex::new(Held {
                at: 0,
                values: HashMap::new(),
            }),
        }
    }

    /// The value held for `key`, or `read` again when a watched table moved
    /// since it was read. One caller reads at a time, whatever its key, and
    /// the others wait for its answer.
    pub fn get(
        &self,
        pool: &Pool,
        key: K,
        read: impl FnOnce(&Pool) -> Result<T>,
    ) -> Result<Arc<T>> {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        let read_at = self.changes.current();
        if held.at != read_at {
            held.at = read_at;
            held.values.clear();
        }
        if let Some(value) = held.values.get(&key) {
            return Ok(Arc::clone(value));
        }
        let value = Arc::new(read(pool)?);
        held.values.insert(key, Arc::clone(&value));
        Ok(value)
    }
}

#[cfg(test)]
mod tests;
