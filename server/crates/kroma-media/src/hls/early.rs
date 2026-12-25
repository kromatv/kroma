//! A remux from the middle of a film, started while the probe still looks for
//! the keyframe it begins on. The probe nearly always asks for the second the
//! remux was started from, and the film is there that much sooner.

use std::path::{Path, PathBuf};

use tokio::process::Child;

use super::ffmpeg::Remux;
use super::reclaim::discard_dir;
use super::start::seeks;

const SAME_SECOND: f64 = 0.0005;

/// A remux nobody has been told of, gone with its files unless [`Self::from`]
/// takes it up.
pub(super) struct Early {
    seek: f64,
    child: Child,
    dir: Scratch,
}

struct Scratch(PathBuf);

impl Scratch {
    fn kept(mut self) -> PathBuf {
        std::mem::take(&mut self.0)
    }
}

impl Drop for Scratch {
    fn drop(&mut self) {
        discard_dir(&self.0);
    }
}

impl Early {
    /// Starts `remux` in `dir`, where a guess that turns out wrong costs a read
    /// of the film and no more.
    pub(super) async fn start(remux: &Remux<'_>, dir: &Path) -> Option<Self> {
        if !(seeks(remux.start_secs) && remux.copies_the_picture()) {
            return None;
        }
        let dir = dir.with_extension(kroma_primitives::random_token());
        let child = remux.spawn_into(&dir).await.ok()?;
        Some(Self {
            seek: remux.start_secs,
            child,
            dir: Scratch(dir),
        })
    }

    /// The remux and where it writes, if it began at `seek`.
    pub(super) fn from(self, seek: f64) -> Option<(Child, PathBuf)> {
        ((self.seek - seek).abs() < SAME_SECOND).then(|| (self.child, self.dir.kept()))
    }
}

#[cfg(test)]
mod tests;
