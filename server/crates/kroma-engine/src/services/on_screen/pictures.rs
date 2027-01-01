//! Pictures of a film, one every few seconds, for the faces on them.

use std::path::PathBuf;

use anyhow::{Result, anyhow, ensure};
use kroma_media::VideoEngine;
use kroma_media::ffmpeg_gate::Footprint;
use kroma_media::storyboard::{Decode, Drawing, Grabber, probe};
use tempfile::TempDir;

use crate::model::MediaItem;
use crate::services::jobs::JobContext;
use crate::services::video_engine;

/// How far apart the pictures are.
pub const EVERY_S: u32 = 6;

/// A film pictures are taken from.
pub struct Film<'a> {
    ctx: &'a JobContext,
    path: &'a str,
    decode: Decode,
    drawing: Drawing,
    need: Footprint,
    /// The second of each picture.
    pub seconds: Vec<u32>,
}

/// A picture of the film, in a folder that goes with the batch it came in.
pub struct Picture {
    pub second: u32,
    pub file: PathBuf,
}

impl<'a> Film<'a> {
    pub fn open(ctx: &'a JobContext, item: &'a MediaItem) -> Result<Self> {
        let path = item.abs_path.as_deref().ok_or_else(|| anyhow!("no media file"))?;
        let ms = item.duration_ms.filter(|ms| *ms > 0).ok_or_else(|| anyhow!("unknown duration"))?;
        let need = Footprint::decoding(item.video.as_ref());
        let seconds = (ms / 1000) as u32;
        Ok(Self {
            ctx,
            path,
            decode: probe(path, f64::from(seconds), need),
            drawing: Drawing::whole(item.video.as_ref()),
            need,
            seconds: (0..seconds).step_by(EVERY_S as usize).collect(),
        })
    }

    /// The pictures at `seconds`, each once: where the film has one key picture for
    /// several of them, the first alone stands for it.
    pub fn pictures(&self, seconds: &[u32]) -> Result<(TempDir, Vec<Picture>)> {
        let scratch = tempfile::Builder::new().prefix("kroma-faces-").tempdir()?;
        self.grab(seconds, &scratch)?;
        ensure!(!self.ctx.cancelled(), "cancelled");
        let mut before = Vec::new();
        let mut pictures = Vec::new();
        for (place, second) in seconds.iter().enumerate() {
            let file = scratch.path().join(self.drawing.name_of(place as u32));
            let picture = std::fs::read(&file).unwrap_or_default();
            if !picture.is_empty() && picture != before {
                pictures.push(Picture { second: *second, file });
                before = picture;
            }
        }
        Ok((scratch, pictures))
    }

    fn grab(&self, seconds: &[u32], scratch: &TempDir) -> Result<()> {
        let cancel = || self.ctx.cancelled();
        let grabber = Grabber {
            input: self.path,
            decode: self.decode,
            drawing: self.drawing,
            need: self.need,
            cancel: &cancel,
        };
        let taken = match video_engine::offered(&self.ctx.state) {
            VideoEngine::Kv1 => grabber
                .grab_found(seconds, scratch.path())
                .or_else(|_| grabber.grab(seconds, scratch.path())),
            VideoEngine::Ffmpeg => grabber.grab(seconds, scratch.path()),
        };
        taken.map_err(|why| anyhow!(why))
    }
}

#[cfg(test)]
mod tests;
