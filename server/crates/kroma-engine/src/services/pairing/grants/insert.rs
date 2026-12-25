use std::collections::HashMap;

use kroma_primitives::now_secs;

use crate::services::auth::random_token;

use super::{tick, Entry, Filed, Filing, Grants, Inserted};

#[cfg(test)]
mod tests;

impl<M: Filing> Grants<M> {
    /// File `meta` in its own scope under the first free handle `mint` produces,
    /// replacing whatever the same caller filed before, under ONE lock:
    /// forgetting, counting and inserting in three calls is a race where a
    /// device re-announcing frees its slot and loses it to whoever asked in
    /// between.
    ///
    /// A scope already holding its share is refused, because those slots belong
    /// to the devices that took them. A full STORE is not: it takes the
    /// least-recently-seen entry of whichever OTHER scope holds the most, so a
    /// flood spread across many scopes is displaced by the callers it was
    /// crowding out and no scope can cost another one its place. Only a store
    /// holding nothing outside the caller's own scope refuses.
    pub fn insert(&self, meta: M, mint: impl FnMut() -> String) -> Inserted {
        let mut map = self.map.lock().unwrap();
        self.reap(&mut map);
        let orphans = map
            .extract_if(|_, held| meta.replaces(&held.meta))
            .filter_map(|(_, replaced)| replaced.orphaned())
            .collect();
        let filed = self
            .makes_room(&mut map, &meta.scope())
            .then(|| file(&mut map, meta, mint));
        Inserted { filed, orphans }
    }

    fn makes_room(&self, map: &mut HashMap<String, Entry<M>>, scope: &M::Scope) -> bool {
        let held = map.values().filter(|e| e.meta.scope() == *scope).count();
        if held >= self.per_scope {
            return false;
        }
        if map.len() < self.capacity {
            return true;
        }
        let evicted = crowded_out(map, scope).and_then(|handle| map.remove(&handle));
        evicted.map(|entry| self.abandon(entry)).is_some()
    }
}

fn file<M>(
    map: &mut HashMap<String, Entry<M>>,
    meta: M,
    mut mint: impl FnMut() -> String,
) -> Filed {
    let mut handle = mint();
    while map.contains_key(&handle) {
        handle = mint();
    }
    let secret = random_token();
    let entry = Entry {
        secret: secret.clone(),
        fresh_at: now_secs(),
        seen: tick(),
        meta,
        granted: None,
    };
    map.insert(handle.clone(), entry);
    Filed { handle, secret }
}

// The entry seen longest ago, of the biggest scope that is not `spared`: a flood only crowds
// itself out.
fn crowded_out<M: Filing>(map: &HashMap<String, Entry<M>>, spared: &M::Scope) -> Option<String> {
    let mut share: HashMap<M::Scope, usize> = HashMap::new();
    for entry in map.values() {
        *share.entry(entry.meta.scope()).or_default() += 1;
    }
    map.iter()
        .filter(|(_, e)| e.meta.scope() != *spared)
        .max_by_key(|(_, e)| {
            (
                share.get(&e.meta.scope()).copied().unwrap_or_default(),
                std::cmp::Reverse(e.seen),
            )
        })
        .map(|(handle, _)| handle.clone())
}
