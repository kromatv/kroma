//! How many sessions are kept at once and how many bytes of them, and which one
//! goes first.

use std::collections::HashMap;
use std::sync::Arc;
use std::sync::atomic::Ordering;
use std::time::Instant;

use super::reclaim::{dir_bytes, is_quiet};
use super::session::{Session, Sessions};

const FILMS_READ_HERE: usize = 64;

/// The places a session takes one of: an ffmpeg keeps a processor and a disk
/// busy, a film read here only the memory of its last piece.
#[derive(Clone, Copy, PartialEq, Eq, Debug)]
pub(super) enum Places {
    Ffmpeg,
    Here,
}

impl Places {
    pub(super) fn of(session: &Session) -> Self {
        match session.child {
            Some(_) => Self::Ffmpeg,
            None => Self::Here,
        }
    }

    fn taken(self, map: &HashMap<String, Arc<Session>>) -> usize {
        map.values().filter(|session| Self::of(session) == self).count()
    }
}

impl Sessions {
    pub(super) fn places(&self, places: Places) -> usize {
        match places {
            Places::Ffmpeg => self.cap,
            Places::Here => FILMS_READ_HERE.max(self.cap),
        }
    }

    // The routes are anonymous, so a session being read looks like one that was left: only one
    // that has gone quiet is taken.
    pub(super) async fn make_room(
        &self,
        map: &mut HashMap<String, Arc<Session>>,
        places: Places,
    ) -> bool {
        let most = self.places(places);
        while places.taken(map) >= most {
            let Some(oldest) = quietest(map, places).await else {
                break;
            };
            self.evict(map, &oldest).await;
        }
        self.trim(map, self.excess()).await;
        places.taken(map) < most
    }

    // An unlimited budget must not pay for a walk of the whole cache.
    pub(super) fn excess(&self) -> u64 {
        match self.budget.load(Ordering::Relaxed) {
            0 => 0,
            budget => self.bytes().saturating_sub(budget),
        }
    }

    pub(super) async fn trim(
        &self,
        map: &mut HashMap<String, Arc<Session>>,
        mut excess: u64,
    ) {
        while excess > 0 && Places::Ffmpeg.taken(map) > 1 {
            let Some(oldest) = quietest(map, Places::Ffmpeg).await else {
                break;
            };
            excess = excess.saturating_sub(map[&oldest].shelf.folder().map_or(0, dir_bytes));
            self.evict(map, &oldest).await;
        }
    }
}

async fn quietest(map: &HashMap<String, Arc<Session>>, places: Places) -> Option<String> {
    let mut oldest = None;
    for (key, session) in map.iter().filter(|(_, session)| Places::of(session) == places) {
        let read = (*session.last_access.lock().await, key);
        oldest = Some(oldest.map_or(read, |older| read.min(older)));
    }
    let (last_access, key) = oldest?;
    is_quiet(last_access, Instant::now()).then(|| key.clone())
}

#[cfg(test)]
mod tests;
