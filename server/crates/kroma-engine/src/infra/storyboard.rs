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
use kroma_media::VideoEngine;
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
        let (key, _) = Self::looked_up(item.abs_path.clone()?, tile_path(item)).await;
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

    /// The sheet `item`'s scrub bar is drawn from, once it is written. Blocking, as
    /// [`Self::files`] is.
    pub fn drawn(&self, item: &MediaItem) -> Option<PathBuf> {
        let mut files = self.files(item).into_iter();
        files.find(|file| file.extension() != Some("json".as_ref()) && file.exists())
    }

    /// Whether `item`'s storyboard is already on disk.
    pub fn is_cached(&self, item: &MediaItem) -> bool {
        let abs = item.abs_path.as_deref();
        abs.is_some_and(|abs| self.cached(abs, item, "json").exists())
    }

    /// The manifest if cached; otherwise kick off generation by `engine` (deduped +
    /// concurrency-bounded) and report `Pending` for the caller to poll.
    pub async fn get(&self, item: &MediaItem, engine: VideoEngine) -> Status {
        let Some(source) = playable(item, engine) else {
            return Status::Unavailable;
        };
        let (key, exists) = Self::looked_up(source.path.clone(), tile_path(item)).await;
        let kept = tokio::fs::read(self.file(&key, "json")).await;
        match serde_json::from_slice(&kept.unwrap_or_default()) {
            Ok(manifest) => Status::Ready(manifest),
            Err(_) if exists => self.pending(source, key, item.id.clone()),
            // An offline mount must not start an ffmpeg, let alone one a poll.
            Err(_) => Status::Unavailable,
        }
    }

    // A stalled mount must not hold a runtime thread.
    async fn looked_up(abs: String, tiles: &'static str) -> (String, bool) {
        let look = move || (Self::key(&abs, tiles), Path::new(&abs).exists());
        let seen = tokio::task::spawn_blocking(look).await;
        seen.unwrap_or_default()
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
            let draw = move || sheet.generate(&source, &|| false);
            let drawn = tokio::task::spawn_blocking(draw).await;
            let made = drawn.map_err(|crash| crash.to_string()).flatten();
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
    engine: VideoEngine,
}

fn playable(item: &MediaItem, engine: VideoEngine) -> Option<Source> {
    let path = item.abs_path.clone()?;
    let ms = item.duration_ms.filter(|&d| d > 0)?;
    Some(Source {
        path,
        duration_s: ms as f64 / 1000.0,
        footprint: Footprint::decoding(item.video.as_ref()),
        engine,
    })
}

#[cfg(test)]
mod tests;
