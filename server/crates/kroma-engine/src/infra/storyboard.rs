//! YouTube-style scrub-bar preview "storyboard": one sprite sheet (a mosaic of
//! evenly-spaced thumbnails) plus a tiny JSON manifest, generated once per file
//! and cached on disk. The player shows the tile under the cursor via CSS
//! `background-position` - no per-frame work, a single image fetch.

use std::collections::HashMap;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use serde::{Deserialize, Serialize};
use tokio::sync::Semaphore;
use tracing::warn;

use crate::model::MediaItem;
use kroma_media::ffmpeg_gate::Footprint;
use kroma_primitives::short_hash;

mod render;

use render::Sheet;

// Bump to invalidate every cached sheet when the generation parameters change.
const VERSION: u32 = 3;
// Max concurrent storyboard items, keeping generation off the HLS remux's
// back when several items are opened at once.
const MAX_CONCURRENT: usize = 2;
// After a failed generation, don't retry the same key for this long: the
// player polls the manifest every few seconds, and without a cooldown a
// persistent failure would re-spawn ffmpeg on every poll.
const FAIL_COOLDOWN: Duration = Duration::from_secs(120);

/// What the player needs to map a cursor time → a tile in the sheet.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Manifest {
    // The `v` query param busts the immutable cache when the source file (its
    // mtime) changes.
    pub url: String,
    pub interval: f64,
    pub tile_w: u32,
    pub tile_h: u32,
    pub cols: u32,
    pub rows: u32,
    // Trailing grid cells beyond this may be blank padding.
    pub count: u32,
    pub duration: f64,
}

pub enum Status {
    Ready(Manifest),
    Pending,
    Unavailable,
}

pub struct Storyboard {
    dir: PathBuf,
    attempts: Arc<Mutex<HashMap<String, Attempt>>>,
    sem: Arc<Semaphore>,
}

enum Attempt {
    Running,
    FailedAt(Instant),
}

impl Storyboard {
    pub fn new(data_dir: &Path) -> Self {
        Self {
            dir: data_dir.join("storyboards"),
            attempts: Arc::default(),
            sem: Arc::new(Semaphore::new(MAX_CONCURRENT)),
        }
    }

    // Bumping the source remaps the key, so a replaced file regenerates
    // instead of serving a stale sheet.
    #[tracing::instrument(level = "trace", skip_all, name = "Storyboard::key")]
    fn key(abs: &str, tiles: &str) -> String {
        let mtime = std::fs::metadata(abs).map_or(0, |meta| kroma_primitives::changed_secs(&meta));
        short_hash(&format!("{abs}:{mtime}:v{VERSION}{tiles}"))
    }

    fn cached(&self, abs: &str, item: &MediaItem, ext: &str) -> PathBuf {
        self.file(&Self::key(abs, tile_path(item)), ext)
    }

    fn file(&self, key: &str, ext: &str) -> PathBuf {
        self.dir.join(format!("{key}.{ext}"))
    }

    /// Cached sheet bytes + content type for `item`, trying WebP then JPEG; `None`
    /// if it has not been generated yet.
    pub async fn sheet(&self, item: &MediaItem) -> Option<(Vec<u8>, &'static str)> {
        let abs = item.abs_path.clone()?;
        let tiles = tile_path(item);
        // `key` derivation does a blocking `fs::metadata`; run it off the async
        // worker so a stalled mount can't wedge the runtime.
        let key = tokio::task::spawn_blocking(move || Self::key(&abs, tiles))
            .await
            .ok()?;
        for (ext, ct) in [("webp", "image/webp"), ("jpg", "image/jpeg")] {
            if let Ok(bytes) = tokio::fs::read(self.file(&key, ext)).await {
                return Some((bytes, ct));
            }
        }
        None
    }

    /// Delete `item`'s cached sheet + manifest, so a reprocess regenerates it
    /// (the cache key is content-addressed, so this is the only way to force a
    /// rebuild without a source change).
    pub fn invalidate(&self, item: &MediaItem) {
        for path in self.files(item) {
            let _ = std::fs::remove_file(path);
        }
    }

    /// The files `item`'s scrub bar is drawn from, written yet or not. Blocking:
    /// their names hold the source's mtime.
    pub fn files(&self, item: &MediaItem) -> Vec<PathBuf> {
        let Some(abs) = item.abs_path.as_deref() else {
            return Vec::new();
        };
        let key = Self::key(abs, tile_path(item));
        ["json", "webp", "jpg"]
            .map(|ext| self.file(&key, ext))
            .into()
    }

    /// Whether `item`'s storyboard is already on disk.
    pub fn is_cached(&self, item: &MediaItem) -> bool {
        let abs = item.abs_path.as_deref();
        abs.is_some_and(|abs| self.cached(abs, item, "json").exists())
    }

    /// The manifest if cached; otherwise kick off generation (deduped +
    /// concurrency-bounded) and report `Pending` for the caller to poll.
    pub async fn get(&self, item: &MediaItem) -> Status {
        let Some(source) = playable(item) else {
            return Status::Unavailable;
        };
        // A stalled mount must not hold a runtime thread. An offline one must not start an ffmpeg
        // either, let alone one a poll.
        let abs = source.path.clone();
        let tiles = tile_path(item);
        let Ok((key, exists)) =
            tokio::task::spawn_blocking(move || (Self::key(&abs, tiles), Path::new(&abs).exists()))
                .await
        else {
            return Status::Unavailable;
        };
        if let Ok(bytes) = tokio::fs::read(self.file(&key, "json")).await {
            if let Ok(manifest) = serde_json::from_slice(&bytes) {
                return Status::Ready(manifest);
            }
        }
        if !exists {
            return Status::Unavailable;
        }
        self.pending(source, key, item.id.clone())
    }

    fn pending(&self, source: Source, key: String, item_id: String) -> Status {
        let mut attempts = self.attempts.lock().unwrap();
        match attempts.get(&key) {
            Some(Attempt::Running) => return Status::Pending,
            Some(Attempt::FailedAt(at)) if at.elapsed() < FAIL_COOLDOWN => {
                return Status::Unavailable;
            }
            _ => attempts.insert(key.clone(), Attempt::Running),
        };
        let (dir, attempts, sem) = (self.dir.clone(), self.attempts.clone(), self.sem.clone());
        tokio::spawn(async move {
            let _permit = sem.acquire_owned().await; // bound concurrent ffmpeg
            let sheet = Sheet {
                dir,
                key: key.clone(),
                item_id: item_id.clone(),
            };
            let made = tokio::task::spawn_blocking(move || sheet.generate(&source, &|| false))
                .await
                .unwrap_or_else(|e| Err(format!("generation task crashed: {e}")));
            let mut attempts = attempts.lock().unwrap();
            attempts.remove(&key);
            if let Err(reason) = made {
                warn!(item = %item_id, "storyboard generation failed: {reason}");
                attempts.insert(key, Attempt::FailedAt(Instant::now()));
            }
        });
        Status::Pending
    }
}

fn tile_path(item: &MediaItem) -> &'static str {
    tiles_of(item.video.as_ref().and_then(|video| video.bit_depth))
}

fn tiles_of(bit_depth: Option<u32>) -> &'static str {
    match bit_depth {
        Some(depth) if depth > 8 => ":rgb24",
        _ => "",
    }
}

struct Source {
    path: String,
    duration_s: f64,
    footprint: Footprint,
}

fn playable(item: &MediaItem) -> Option<Source> {
    let path = item.abs_path.clone()?;
    let ms = item.duration_ms.filter(|&d| d > 0)?;
    Some(Source {
        path,
        duration_s: ms as f64 / 1000.0,
        footprint: Footprint::decoding(item.video.as_ref()),
    })
}

#[cfg(test)]
mod tests;
