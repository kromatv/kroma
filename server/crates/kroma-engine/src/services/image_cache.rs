//! What the image cache holds, measured behind whoever asks: it is one folder
//! of tens of thousands of files, and a cold disk takes half a minute to give
//! the size of each.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};

use serde::{Deserialize, Serialize};
use tokio::task::JoinHandle;

use crate::infra::folder_usage::FolderUsage;
use crate::infra::image::images_dir;

const FRESH_FOR_MS: i64 = 60 * 60 * 1000;
const LAST_MEASURE: &str = "image-cache.json";

#[derive(Clone, Copy, Serialize, Deserialize)]
struct Measure {
    usage: FolderUsage,
    at_ms: i64,
}

impl Measure {
    fn is_fresh(&self) -> bool {
        (0..FRESH_FOR_MS).contains(&(kroma_primitives::now_ms() - self.at_ms))
    }
}

/// The image cache of one data folder, and the last measure of it.
pub struct ImageCache {
    data_dir: PathBuf,
    last: Mutex<Option<Measure>>,
    measuring: AtomicBool,
}

impl ImageCache {
    /// The cache under `data_dir`, with the measure an earlier start left.
    pub fn new(data_dir: &Path) -> Self {
        let last = std::fs::read(data_dir.join(LAST_MEASURE))
            .ok()
            .and_then(|kept| serde_json::from_slice(&kept).ok());
        Self {
            data_dir: data_dir.to_path_buf(),
            last: Mutex::new(last),
            measuring: AtomicBool::new(false),
        }
    }

    /// What the cache held at the last measure, `None` before the first one
    /// ends. It never waits: a measure more than an hour old is taken again
    /// behind the answer. Call it inside the runtime.
    pub fn usage(self: &Arc<Self>) -> Option<FolderUsage> {
        let last = *self.last();
        if !last.is_some_and(|last| last.is_fresh()) {
            self.measure_behind();
        }
        last.map(|last| last.usage)
    }

    /// Reads the size of every file of the cache, and holds the sum for
    /// [`Self::usage`]. Blocking; run it on a blocking thread.
    pub fn measure(&self) -> FolderUsage {
        let usage = FolderUsage::of(&images_dir(&self.data_dir));
        let measure = Measure {
            usage,
            at_ms: kroma_primitives::now_ms(),
        };
        *self.last() = Some(measure);
        if let Ok(kept) = serde_json::to_vec(&measure) {
            let _ = std::fs::write(self.data_dir.join(LAST_MEASURE), kept);
        }
        usage
    }

    fn measure_behind(self: &Arc<Self>) -> Option<JoinHandle<()>> {
        if self.measuring.swap(true, Ordering::AcqRel) {
            return None;
        }
        let me = Arc::clone(self);
        Some(tokio::task::spawn_blocking(move || {
            kroma_perf::job("images.measure", || me.measure());
            me.measuring.store(false, Ordering::Release);
        }))
    }

    fn last(&self) -> MutexGuard<'_, Option<Measure>> {
        self.last.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests;
