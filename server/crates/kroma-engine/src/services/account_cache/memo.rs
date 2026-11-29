use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};

const CAPACITY: usize = 4096;

pub(super) struct Entry<V> {
    pub(super) value: V,
    pub(super) until: i64,
}

struct Shelf<V> {
    generation: u64,
    entries: HashMap<String, Entry<V>>,
}

pub(super) struct Memo<V>(Mutex<Shelf<V>>);

impl<V> Default for Memo<V> {
    fn default() -> Self {
        Memo(Mutex::new(Shelf {
            generation: 0,
            entries: HashMap::new(),
        }))
    }
}

impl<V: Clone> Memo<V> {
    pub(super) fn recall(&self, key: &str, generation: u64, now: i64) -> Option<V> {
        let shelf = self.shelf();
        if shelf.generation != generation {
            return None;
        }
        let entry = shelf.entries.get(key).filter(|entry| entry.until > now)?;
        Some(entry.value.clone())
    }

    pub(super) fn keep(&self, read_at: u64, key: String, entry: Entry<V>) {
        let mut shelf = self.shelf();
        if read_at < shelf.generation {
            return;
        }
        if read_at > shelf.generation || shelf.entries.len() >= CAPACITY {
            shelf.entries.clear();
            shelf.generation = read_at;
        }
        shelf.entries.insert(key, entry);
    }

    fn shelf(&self) -> MutexGuard<'_, Shelf<V>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
