//! Putting back one cached image whose file is gone. The rows that name its
//! path say which title it belongs to, and enriching that title again caches
//! every image its payload names under the same content-addressed name. A
//! picture kept beside a title's files is cached again from that file, one
//! found inside a video from that video, and the portrait of a person found on
//! TMDB from the address it came from.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tokio::sync::Semaphore;

use crate::db;
use crate::infra::image;
use crate::services::{art_beside, art_embedded};
use crate::state::SharedState;

const SEARCHES_AT_ONCE: usize = 2;
const MISS_REMEMBERED_FOR: Duration = Duration::from_secs(60);
const MISSES_KEPT: usize = 1024;

/// One lock per subject, so a page of stills from one show enriches it once
/// and the other requests find their file when the first is done. Names that
/// no row claimed are not searched for again for a minute, and only a few
/// searches run at once.
pub struct Inflight {
    locks: Mutex<HashMap<String, Arc<tokio::sync::Mutex<()>>>>,
    searches: Arc<Semaphore>,
    misses: Mutex<HashMap<String, Instant>>,
}

impl Default for Inflight {
    fn default() -> Self {
        Self {
            locks: Mutex::default(),
            searches: Arc::new(Semaphore::new(SEARCHES_AT_ONCE)),
            misses: Mutex::default(),
        }
    }
}

impl Inflight {
    fn lock_for(&self, key: &str) -> Arc<tokio::sync::Mutex<()>> {
        let mut map = held(&self.locks);
        map.entry(key.to_string()).or_default().clone()
    }

    fn missed_lately(&self, name: &str, now: Instant) -> bool {
        held(&self.misses)
            .get(name)
            .is_some_and(|at| now.duration_since(*at) < MISS_REMEMBERED_FOR)
    }

    fn remember_miss(&self, name: &str, now: Instant) {
        let mut misses = held(&self.misses);
        if misses.len() >= MISSES_KEPT {
            misses.retain(|_, at| now.duration_since(*at) < MISS_REMEMBERED_FOR);
        }
        if misses.len() >= MISSES_KEPT {
            misses.clear();
        }
        misses.insert(name.to_string(), now);
    }
}

fn held<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Whether `name` is on disk once the title it belongs to has been enriched
/// again, once the picture kept beside a title's files that it is named after
/// has been cached again, or once the portrait TMDB found for a person written
/// for a title has been fetched again. False when no row names it, when there
/// is no provider to ask, or when the provider could not be reached.
#[tracing::instrument(level = "trace", skip_all)]
pub async fn refill(state: &SharedState, name: &str) -> bool {
    let path = image::images_dir(&state.config.data_dir).join(name);
    let url = format!("{}{name}", image::PUBLIC_PREFIX);
    if image::kept_from_the_media(name) {
        return refill_beside(state, path, url).await;
    }
    let refills = &state.art_refills;
    if refills.missed_lately(name, Instant::now()) {
        return false;
    }
    let Some(owner) = owner_of(state, &url).await else {
        let found = refill_portrait(state, url).await;
        if !found {
            refills.remember_miss(name, Instant::now());
        }
        return found;
    };
    let lock = refills.lock_for(&format!("{}:{}", owner.kind, owner.id));
    let _held = lock.lock().await;
    if path.exists() {
        return true;
    }
    let is_show = owner.kind == db::metadata_core::SHOW;
    let st = state.clone();
    let _ = tokio::task::spawn_blocking(kroma_perf::carry(move || {
        crate::services::enrich::enrich_one(&st, &owner.id, is_show)
    }))
    .await;
    path.exists()
}

async fn owner_of(state: &SharedState, url: &str) -> Option<db::ArtOwner> {
    let permit = Arc::clone(&state.art_refills.searches)
        .acquire_owned()
        .await
        .ok()?;
    let pool = state.db.clone();
    let asked = url.to_string();
    let found = tokio::task::spawn_blocking(kroma_perf::carry(move || {
        let _permit = permit;
        db::art_owner(&pool, &asked)
    }));
    found.await.ok()?.ok().flatten()
}

async fn refill_beside(state: &SharedState, path: PathBuf, url: String) -> bool {
    let pool = state.db.clone();
    let asked = url.clone();
    let found = tokio::task::spawn_blocking(kroma_perf::carry(move || {
        db::art_beside::source_of(&pool, &asked)
    }))
    .await;
    let Ok(Ok(Some(source))) = found else {
        return path.exists();
    };
    let lock = state.art_refills.lock_for(&url);
    let _held = lock.lock().await;
    if path.exists() {
        return true;
    }
    let pool = state.db.clone();
    let cached = tokio::task::spawn_blocking(kroma_perf::carry(move || {
        let cached = cache_kept(&source, &path);
        if !cached {
            let _ = db::art_beside::forget(&pool, &url);
        }
        cached
    }));
    cached.await.unwrap_or(false)
}

fn cache_kept(source: &db::art_beside::Source, out: &Path) -> bool {
    let picture = Path::new(&source.path);
    let Some(stream) = source.stream else {
        let width = art_beside::max_width(&source.role);
        return image::cache_picture_beside(picture, out, width);
    };
    let attached = image::Attached {
        video: picture,
        stream,
    };
    art_embedded::extract(attached, out, &source.role)
}

async fn refill_portrait(state: &SharedState, url: String) -> bool {
    let pool = state.db.clone();
    let data_dir = state.config.data_dir.clone();
    let cached = tokio::task::spawn_blocking(kroma_perf::carry(move || {
        let Ok(Some(source)) = db::people_found::source_of(&pool, &url) else {
            return false;
        };
        image::cache_remote(&data_dir, &source).is_some_and(|cached| cached == url)
    }));
    cached.await.unwrap_or(false)
}

#[cfg(test)]
mod tests;
