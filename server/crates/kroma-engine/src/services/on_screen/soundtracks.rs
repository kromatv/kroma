//! The public file of soundtracks, as this server keeps it. It is downloaded whole, the
//! same for every server, so nobody learns which films this one has.

use std::fs::{self, File};
use std::path::{Path, PathBuf};
use std::time::{Duration, SystemTime};

use anyhow::Result;
use kroma_primitives::sha256_file;

use crate::db::soundtracks::Soundtracks;
use crate::services::updates::Published;
use crate::state::SharedState;

const RELEASE: &str = "soundtracks";
const NAME: &str = "soundtracks.db";
const MOST_BYTES: u64 = 1024 * 1024 * 1024;
const ASKED_EVERY: Duration = Duration::from_hours(7 * 24);

/// The file this server keeps, or `None` before it has one.
pub fn open(state: &SharedState) -> Result<Option<Soundtracks>> {
    let kept = place(state);
    if kept.is_file() {
        return Soundtracks::open(&kept);
    }
    Ok(None)
}

/// Downloads the file when the one kept is a week old and another was published, or
/// when none is kept.
pub fn refresh(state: &SharedState) -> Result<()> {
    let kept = place(state);
    if is_recent(&kept) {
        return Ok(());
    }
    let Some(published) = Published::find(state, RELEASE, NAME)? else {
        return Ok(());
    };
    if sha256_file(&kept).is_ok_and(|sha256| sha256 == published.sha256) {
        File::options().append(true).open(&kept)?.set_modified(SystemTime::now())?;
        return Ok(());
    }
    let partial = kept.with_extension("partial");
    let checked = published.download(&partial, MOST_BYTES).and_then(|()| published.verify(&partial));
    if checked.is_err() {
        let _ = fs::remove_file(&partial);
    }
    checked?;
    fs::rename(partial, kept)?;
    Ok(())
}

/// Removes the file, for a server that no longer looks for songs.
pub fn forget(state: &SharedState) {
    let _ = fs::remove_file(place(state));
}

fn place(state: &SharedState) -> PathBuf {
    state.config.data_dir.join(NAME)
}

// The file's own date is when it was last compared with the one published.
fn is_recent(kept: &Path) -> bool {
    let asked = fs::metadata(kept).and_then(|meta| meta.modified());
    asked.is_ok_and(|at| at.elapsed().is_ok_and(|age| age < ASKED_EVERY))
}

#[cfg(test)]
mod tests;
