//! A value read from the database once, and read again only after a table it
//! was read from was written.

use std::sync::{Arc, Mutex, PoisonError};

use anyhow::Result;

use crate::db::{Generation, Pool};

/// What `read` last returned, while none of the watched tables moved.
pub struct Watched<T> {
    changes: Generation,
    held: Mutex<Option<(u64, Arc<T>)>>,
}

impl<T> Watched<T> {
    /// Held until one of `tables` is written through `pool`. Writes through
    /// another pool go unseen, as [`crate::db::PoolInner::watch`] says.
    pub fn new(pool: &Pool, tables: &[&str]) -> Self {
        Self {
            changes: pool.watch(tables),
            held: Mutex::new(None),
        }
    }

    /// The value held, or `read` again when a watched table moved since. One
    /// caller reads at a time, and the others wait for its answer.
    pub fn get(&self, pool: &Pool, read: impl FnOnce(&Pool) -> Result<T>) -> Result<Arc<T>> {
        let mut held = self.held.lock().unwrap_or_else(PoisonError::into_inner);
        let read_at = self.changes.current();
        if let Some((_, value)) = held.as_ref().filter(|(at, _)| *at == read_at) {
            return Ok(Arc::clone(value));
        }
        let value = Arc::new(read(pool)?);
        *held = Some((read_at, Arc::clone(&value)));
        Ok(value)
    }
}

#[cfg(test)]
mod tests;
