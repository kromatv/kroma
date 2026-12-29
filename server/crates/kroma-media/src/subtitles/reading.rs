use std::path::PathBuf;

use super::{extract_vtt, lines, timeout_for};
use crate::VideoEngine;

/// Who reads the lines of a film, and what makes them stop.
pub struct Reading<'a> {
    pub engine: VideoEngine,
    pub cancel: &'a dyn Fn() -> bool,
}

impl Reading<'_> {
    /// [`extract_vtt`], but for the tracks [`kv1`] finds by their places in the
    /// film: those cost a few reads, where ffmpeg goes through all of it.
    pub fn write(&self, input: &str, tracks: &[(usize, PathBuf)]) -> Result<usize, String> {
        let (landed, left) = match self.engine {
            VideoEngine::Kv1 => lines::write(input, tracks, self.cancel)?,
            VideoEngine::Ffmpeg => (0, tracks.to_vec()),
        };
        extract_vtt(input, &left, timeout_for(input), self.cancel).map(|more| landed + more)
    }
}

#[cfg(test)]
mod tests;
