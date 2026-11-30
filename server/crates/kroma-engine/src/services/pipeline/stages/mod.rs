//! The concrete pipeline stages: each owns a `Stage` descriptor plus its
//! `enumerate`/`process`, wrapping the existing processing code (ffmpeg,
//! chromaprint) so only iteration/skip/retry moves onto the ledger.

use std::collections::HashMap;

use anyhow::Result;

use crate::state::SharedState;

mod common;

pub mod credits;
pub mod embed;
pub mod loudness;
pub mod markers;
pub mod metadata;
pub mod probe;
pub mod ratings;
pub mod storyboard;
pub mod subtitles;

/// The change-signature of each file a stage looks at: `mtime:size`, as the
/// last scan recorded it, so a stage's scope costs one query rather than a
/// `stat` per file. A file the scan has not recorded is `stat`ed, and one that
/// cannot be reads as [`crate::db::pipeline::UNREADABLE_SIG`], which `reconcile`
/// treats as "leave the task alone" rather than a changed input, so a flapping
/// mount does not re-queue the whole library.
#[derive(Default)]
pub(crate) struct FileSigs(HashMap<String, String>);

impl FileSigs {
    pub(crate) fn recorded(state: &SharedState) -> Result<Self> {
        Ok(Self(crate::db::pipeline::recorded_file_sigs(&state.db)?))
    }

    pub(crate) fn of(&self, abs: &str) -> String {
        self.0.get(abs).cloned().unwrap_or_else(|| stat_sig(abs))
    }
}

fn stat_sig(abs: &str) -> String {
    match std::fs::metadata(abs) {
        Ok(m) => {
            let mtime = m
                .modified()
                .ok()
                .and_then(|t| t.duration_since(std::time::UNIX_EPOCH).ok())
                .map(|d| d.as_secs())
                .unwrap_or(0);
            format!("{mtime}:{}", m.len())
        }
        Err(_) => crate::db::pipeline::UNREADABLE_SIG.to_string(),
    }
}

#[cfg(test)]
mod tests;
