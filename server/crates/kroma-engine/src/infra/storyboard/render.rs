//! Turning one item into a published sheet: the sampling plan, the tile passes
//! and the encoded sheet (WebP preferred, JPEG fallback) plus its manifest.

use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};

use kroma_media::VideoEngine;
use kroma_media::ffmpeg_run::Cancel;
use kroma_media::storyboard::{self, Drawing, Plan, TILE_H, TILE_W};
use kroma_media::tmp_file::with_tmp;

use crate::infra::image::{encode_webp, Picture, Webp};
use crate::model::MediaItem;

use super::{playable, Manifest, Source, Storyboard};

const WEBP: Webp = Webp {
    quality: "58",
    ..Webp::POSTER
};

static SCRATCH_SEQ: AtomicU64 = AtomicU64::new(0);

/// Where one item's sheet and manifest go: `<dir>/<key>.*`.
pub(super) struct Sheet {
    pub(super) dir: PathBuf,
    pub(super) key: String,
    pub(super) item_id: String,
}

impl Sheet {
    /// Publishes the sheet before the manifest, so a reader that sees the manifest
    /// always finds the sheet.
    pub(super) fn generate(&self, source: &Source, cancel: Cancel) -> Result<(), String> {
        // Per-run scratch dir, so a crash mid-generation leaves no stray PNGs.
        let seq = SCRATCH_SEQ.fetch_add(1, Ordering::Relaxed);
        let scratch = self
            .dir
            .join(format!(".sb-{}-{}-{seq}", self.key, std::process::id()));
        std::fs::create_dir_all(&scratch)
            .map_err(|e| format!("could not create the storyboard scratch dir: {e}"))?;
        let sheet = mosaic(source, &scratch, cancel).and_then(|mosaic| self.encode(&mosaic));
        let _ = std::fs::remove_dir_all(&scratch);
        sheet?;
        self.describe(source.duration_s)
    }

    fn encode(&self, mosaic: &Path) -> Result<(), String> {
        let webp = |to: &Path| {
            encode_webp(Picture::at(mosaic), to, WEBP)
                .then_some(())
                .ok_or_else(|| "no WebP encoder".to_string())
        };
        let jpeg = |to: &Path| storyboard::encode_jpeg(mosaic, to);
        self.publish("webp", webp).or_else(|no_webp| {
            self.publish("jpg", jpeg)
                .map_err(|e| format!("{no_webp}; {e}"))
        })
    }

    fn describe(&self, duration: f64) -> Result<(), String> {
        let plan = Plan::for_duration(duration);
        let manifest = Manifest {
            url: format!("/api/items/{}/storyboard.img?v={}", self.item_id, self.key),
            interval: f64::from(plan.interval),
            tile_w: TILE_W,
            tile_h: TILE_H,
            cols: plan.cols,
            rows: plan.rows,
            count: plan.count,
            duration,
        };
        let body = serde_json::to_vec(&manifest).map_err(|e| e.to_string())?;
        self.publish("json", |to| {
            std::fs::write(to, &body).map_err(|e| e.to_string())
        })
    }

    fn publish(
        &self,
        ext: &str,
        write: impl FnOnce(&Path) -> Result<(), String>,
    ) -> Result<(), String> {
        let file = self.dir.join(format!("{}.{ext}", self.key));
        with_tmp(&file, |tmp| {
            write(tmp)?;
            std::fs::rename(tmp, &file).map_err(|e| e.to_string())
        })
        .map_err(|e| format!("could not publish the {ext}: {e}"))
    }
}

fn mosaic(source: &Source, scratch: &Path, cancel: Cancel) -> Result<PathBuf, String> {
    let plan = Plan::for_duration(source.duration_s);
    let grabber = storyboard::Grabber {
        input: &source.path,
        decode: storyboard::probe(&source.path, source.duration_s, source.footprint),
        drawing: Drawing::Tile,
        need: source.footprint,
        cancel,
    };
    let seconds = plan.seconds();
    match source.engine {
        VideoEngine::Kv1 => grabber
            .grab_found(&seconds, scratch)
            .or_else(|_| grabber.grab(&seconds, scratch))?,
        VideoEngine::Ffmpeg => grabber.grab(&seconds, scratch)?,
    }
    // Bail before the montage so a half-sampled sheet is never published.
    if cancel() {
        return Err("cancelled".to_string());
    }
    storyboard::fill_gaps(scratch, plan.count);
    let mosaic = scratch.join("mosaic.png");
    storyboard::montage(scratch, &plan, &mosaic)?;
    Ok(mosaic)
}

impl Storyboard {
    /// Synchronously ensure `item`'s storyboard exists (skipping already-cached
    /// ones), aborting the in-flight ffmpeg the moment `cancel` flips (a job/stage
    /// was cancelled) so the current pass stops at the next
    /// poll tick instead of running out the full timeout.
    pub fn generate_blocking_cancellable(
        &self,
        (item, engine): (&MediaItem, VideoEngine),
        cancel: Cancel,
    ) -> Result<(), String> {
        if self.is_cached(item) {
            return Ok(());
        }
        let source = playable(item, engine).ok_or("no media file or unknown duration")?;
        let sheet = Sheet {
            dir: self.dir.clone(),
            key: Self::key(&source.path, super::tile_path(item)),
            item_id: item.id.clone(),
        };
        sheet.generate(&source, cancel)
    }
}
