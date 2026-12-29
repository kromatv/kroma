//! A value read from the database once, and read again only after a table it
//! was read from was written.

use std::collections::HashMap;
use std::hash::Hash;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use anyhow::Result;

use crate::db::{Generation, Pool};

/// What `read` last returned, while none of the watched tables moved.
pub struct Watched<T>(WatchedBy<(), T>);

impl<T> Watched<T> {
    /// Held until one of `tables` is written through `pool`. Writes through
    /// another pool go unseen, as [`crate::db::PoolInner::watch`] says, and so
    /// does every write to a table `WITHOUT ROWID`.
    pub fn new(pool: &Pool, tables: &[&str]) -> Self {
        Self(WatchedBy::new(pool, tables))
    }

    /// The value held, or `read` again when a watched table moved since. One
    /// caller reads at a time, and the others wait for its answer.
    pub fn get(&self, pool: &Pool, read: impl FnOnce(&Pool) -> Result<T>) -> Result<Arc<T>> {
        self.0.get(pool, (), read)
    }

    /// `read` again now if the value was asked for once and a watched table
    /// moved since, so the next caller finds it held.
    pub fn read_ahead(&self, pool: &Pool, read: impl Fn(&Pool) -> Result<T>) -> Result<()> {
        self.0.read_ahead(pool, |pool, ()| read(pool))
    }

    /// A count that moves with every write to a watched table through the pool.
    pub fn generation(&self) -> u64 {
        self.0.generation()
    }
}

/// A [`Watched`] value for each key, such as each language a listing was asked
/// in. A write to one of the tables has every key read again on its next ask.
pub struct WatchedBy<K, T> {
    changes: Generation,
    held: Mutex<HashMap<K, Held<T>>>,
    reading: Mutex<()>,
}

struct Held<T> {
    at: u64,
    value: Arc<T>,
}

impl<K: Eq + Hash + Clone, T> WatchedBy<K, T> {
    /// Held until one of `tables` is written through `pool`, like [`Watched`].
    pub fn new(pool: &Pool, tables: &[&str]) -> Self {
        Self {
            changes: pool.watch(tables),
            held: Mutex::new(HashMap::new()),
            reading: Mutex::new(()),
        }
    }

    /// The value held for `key`, or `read` again when a watched table moved
    /// since it was read. One caller reads at a time, whatever its key: who
    /// needs a read waits for it, and a value held is answered meanwhile.
    pub fn get(
        &self,
        pool: &Pool,
        key: K,
        read: impl FnOnce(&Pool) -> Result<T>,
    ) -> Result<Arc<T>> {
        if let Some(value) = self.current(&key) {
            return Ok(value);
        }
        let _turn = self.reading.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(value) = self.current(&key) {
            return Ok(value);
        }
        let at = self.changes.current();
        let value = Arc::new(read(pool)?);
        let kept = Held {
            at,
            value: Arc::clone(&value),
        };
        self.held().insert(key, kept);
        Ok(value)
    }

    /// The value held for `key`, when no watched table moved since it was read.
    /// It neither reads nor waits for a caller that does.
    pub fn current(&self, key: &K) -> Option<Arc<T>> {
        let at = self.changes.current();
        let held = self.held();
        let kept = held.get(key).filter(|kept| kept.at == at)?;
        Some(Arc::clone(&kept.value))
    }

    /// The value last read for `key`, though a watched table may have moved
    /// since. It neither reads nor waits for a caller that does.
    pub fn last(&self, key: &K) -> Option<Arc<T>> {
        self.held().get(key).map(|kept| Arc::clone(&kept.value))
    }

    /// `read` again now the value of every key asked for once that a watched
    /// table moved since, so the next caller finds it held. A key nobody asked
    /// for is not read.
    pub fn read_ahead(&self, pool: &Pool, read: impl Fn(&Pool, K) -> Result<T>) -> Result<()> {
        self.read_each(pool, self.asked(), read)
    }

    /// [`Self::get`] each of `keys` now, reading only those not held.
    pub fn read_each(
        &self,
        pool: &Pool,
        keys: impl IntoIterator<Item = K>,
        read: impl Fn(&Pool, K) -> Result<T>,
    ) -> Result<()> {
        for key in keys {
            self.get(pool, key.clone(), |pool| read(pool, key))?;
        }
        Ok(())
    }

    /// A count that moves with every write to a watched table through the pool.
    pub fn generation(&self) -> u64 {
        self.changes.current()
    }

    fn asked(&self) -> Vec<K> {
        self.held().keys().cloned().collect()
    }

    fn held(&self) -> MutexGuard<'_, HashMap<K, Held<T>>> {
        self.held.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

/// Log why `read` failed: a value that could not be read ahead of a visit is
/// read by the visit itself. `what` names the value.
pub(crate) fn warn_unread(what: &str, read: Result<()>) {
    if let Err(e) = read {
        tracing::warn!("{what} could not be read before a visit: {e:#}");
    }
}

#[cfg(test)]
mod tests;
