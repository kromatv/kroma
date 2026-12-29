//! Taking sessions away: the concurrency cap, the superseded-sibling sweep, the
//! on-disk byte budget, and the periodic reaper that also advances each live
//! session's retention window.

use std::collections::HashMap;
use std::ffi::OsStr;
use std::fs::DirEntry;
use std::path::{Path, PathBuf};
use std::sync::atomic::Ordering;
use std::sync::Arc;
use std::time::{Duration, Instant};

use tokio::time::sleep;

use super::admission::SUPERSEDED_TRANSCODE_GRACE;
use super::key::same_program;
use super::naming::seg_index;
use super::session::{Session, Sessions};
use super::window::kept_from;

const IDLE_TIMEOUT: Duration = Duration::from_secs(180);
const REAP_INTERVAL: Duration = Duration::from_secs(30);
// Under this age a session counts as being read: never evicted, whatever the
// cap or the byte budget says.
pub(super) const BUDGET_GRACE: Duration = Duration::from_secs(45);
const GONE: &str = ".gone-";

impl Sessions {
    // The routes are anonymous, so a session being read looks like one that was left: only one
    // that has gone quiet is taken.
    pub(super) async fn make_room(&self, map: &mut HashMap<String, Arc<Session>>) -> bool {
        while map.len() >= self.cap {
            let Some(oldest) = quietest(map).await else {
                break;
            };
            self.evict(map, &oldest).await;
        }
        self.trim(map, self.excess()).await;
        map.len() < self.cap
    }

    // An unlimited budget must not pay for a walk of the whole cache.
    fn excess(&self) -> u64 {
        match self.budget.load(Ordering::Relaxed) {
            0 => 0,
            budget => self.bytes().saturating_sub(budget),
        }
    }

    // One that `opener` opened is the anchor they just left, so it goes now. Anyone else's goes
    // once quiet; one still read is marked, and its next request clears the mark.
    pub(super) async fn reap_superseded(
        &self,
        map: &mut HashMap<String, Arc<Session>>,
        key: &str,
        opener: Option<&str>,
    ) -> bool {
        let now = Instant::now();
        let mut stale = Vec::new();
        let mut marked_a_transcode = false;
        for (k, s) in map.iter() {
            if k == key || !same_program(k, key) {
                continue;
            }
            if s.opened_by(opener) || is_quiet(*s.last_access.lock().await, now) {
                stale.push(k.clone());
            } else {
                s.supersede();
                marked_a_transcode |= s.transcodes_video();
            }
        }
        for k in stale {
            self.evict(map, &k).await;
        }
        marked_a_transcode
    }

    async fn trim(&self, map: &mut HashMap<String, Arc<Session>>, mut excess: u64) {
        while excess > 0 && map.len() > 1 {
            let Some(oldest) = quietest(map).await else {
                break;
            };
            excess = excess.saturating_sub(dir_bytes(&map[&oldest].dir));
            self.evict(map, &oldest).await;
        }
    }

    pub(super) async fn evict(&self, map: &mut HashMap<String, Arc<Session>>, key: &str) {
        if let Some(session) = map.remove(key) {
            let _ = session.child.lock().await.start_kill();
            discard_dir(&session.dir);
        }
    }

    // The folders stay: the next start empties their root, and a stop does not wait for gigabytes
    // to be deleted.
    pub(super) async fn close(&self) {
        for (_, session) in self.inner.lock().await.drain() {
            let _ = session.child.lock().await.start_kill();
        }
    }

    // The lock was free during the slow work, and a viewer may have pressed play since.
    async fn evict_if_still_idle(&self, map: &mut HashMap<String, Arc<Session>>, key: &str) {
        let idle = match map.get(key) {
            Some(session) => session.idle_past_its_limit(Instant::now()).await,
            None => false,
        };
        if idle {
            self.evict(map, key).await;
        }
    }

    // Every segment request needs this lock, and deleting or walking a network mount is slow:
    // neither runs under it.
    async fn reap_once(&self) {
        let now = Instant::now();
        let (dead, plans) = {
            let map = self.inner.lock().await;
            let mut dead = Vec::new();
            let mut plans = Vec::new();
            for (id, s) in map.iter() {
                if s.idle_past_its_limit(now).await {
                    dead.push(id.clone());
                } else if let Some(floor) = s.window.floor() {
                    plans.push((s.clone(), floor));
                }
            }
            (dead, plans)
        };
        if !plans.is_empty() {
            let _ = tokio::task::spawn_blocking(move || {
                for (session, floor) in plans {
                    session.prune_behind(floor);
                }
            })
            .await;
        }
        {
            let mut map = self.inner.lock().await;
            for id in dead {
                self.evict_if_still_idle(&mut map, &id).await;
            }
            self.serving.keep_only(&map).await;
        }
        let excess = self.excess();
        self.trim(&mut *self.inner.lock().await, excess).await;
    }

    pub fn spawn_reaper(self: &Arc<Self>) {
        let this = self.clone();
        tokio::spawn(async move {
            loop {
                sleep(REAP_INTERVAL).await;
                this.reap_once().await;
            }
        });
    }
}

impl Session {
    // The mark moves before the files go, so a request never waits for one that
    // is being taken away.
    fn prune_behind(&self, floor: u64) {
        let playlist = std::fs::read_to_string(self.dir.join("index.m3u8")).unwrap_or_default();
        if let Some(cutoff) = kept_from(&playlist, floor) {
            self.window.prune(cutoff);
            prune_dir(&self.dir, cutoff);
        }
    }

    pub(super) fn supersede(&self) {
        self.superseded.store(true, Ordering::Relaxed);
    }

    pub(super) fn keep(&self) {
        self.superseded.store(false, Ordering::Relaxed);
    }

    // A superseded session has minutes of an ordinary idle life taken off it: a
    // remux nobody re-anchored into keeps pulling its input at up to twice
    // realtime, for a playlist nobody is reading.
    pub(super) async fn idle_past_its_limit(&self, now: Instant) -> bool {
        let limit = match (
            self.superseded.load(Ordering::Relaxed),
            self.transcodes_video(),
        ) {
            (true, true) => SUPERSEDED_TRANSCODE_GRACE,
            (true, false) => BUDGET_GRACE,
            (false, _) => IDLE_TIMEOUT,
        };
        now.duration_since(*self.last_access.lock().await) > limit
    }
}

pub(super) fn is_quiet(last_access: Instant, now: Instant) -> bool {
    now.duration_since(last_access) >= BUDGET_GRACE
}

async fn quietest(map: &HashMap<String, Arc<Session>>) -> Option<String> {
    let mut oldest = None;
    for (key, session) in map {
        let read = (*session.last_access.lock().await, key);
        oldest = Some(oldest.map_or(read, |older| read.min(older)));
    }
    let (last_access, key) = oldest?;
    is_quiet(last_access, Instant::now()).then(|| key.clone())
}

// A rename is one operation, so the name is free at once; the recursive delete goes to a blocking
// thread.
pub(super) fn discard_dir(dir: &Path) {
    let Some(doomed) = set_aside(dir) else {
        return;
    };
    tokio::task::spawn_blocking(move || {
        let _ = std::fs::remove_dir_all(&doomed);
    });
}

fn set_aside(dir: &Path) -> Option<PathBuf> {
    let name = dir.file_name().and_then(OsStr::to_str)?;
    let doomed = dir.with_file_name(format!("{name}{GONE}{}", kroma_primitives::random_token()));
    std::fs::rename(dir, &doomed).ok()?;
    Some(doomed)
}

// What an earlier run left there can be gigabytes, so the start does not wait for the delete. A
// folder that is a mount point has no other name to take.
pub(super) fn empty(root: &Path) {
    if set_aside(root).is_none() {
        let _ = std::fs::remove_dir_all(root);
    }
    let _ = std::fs::create_dir_all(root);
    let doomed = all_set_aside(root);
    std::thread::spawn(move || {
        for dir in doomed {
            let _ = std::fs::remove_dir_all(dir);
        }
    });
}

fn all_set_aside(root: &Path) -> Vec<PathBuf> {
    let name = root.file_name().unwrap_or_default().to_string_lossy();
    let doomed = format!("{name}{GONE}");
    let beside = root.parent().into_iter().flat_map(std::fs::read_dir);
    let named = |entry: &DirEntry| entry.file_name().to_string_lossy().starts_with(&doomed);
    beside.flatten().flatten().filter(named).map(|entry| entry.path()).collect()
}

// The playlist keeps listing pruned entries; a request for one 404s rather than
// waiting, and the client re-anchors.
fn prune_dir(dir: &Path, cutoff: u64) {
    for entry in std::fs::read_dir(dir).into_iter().flatten().flatten() {
        if let Some(idx) = entry.file_name().to_str().and_then(seg_index) {
            if idx < cutoff {
                let _ = std::fs::remove_file(entry.path());
            }
        }
    }
}

// A directory on its way out no longer counts, though its files may still be there.
pub(super) fn dir_bytes(dir: &Path) -> u64 {
    walkdir::WalkDir::new(dir)
        .into_iter()
        .filter_entry(|e| !e.file_name().to_string_lossy().contains(GONE))
        .filter_map(Result::ok)
        .filter(|e| e.file_type().is_file())
        .filter_map(|e| e.metadata().ok())
        .map(|m| m.len())
        .sum()
}

#[cfg(test)]
mod tests;
