//! The small files a player asks for as it opens a title, read before it does:
//! the pictures of the scrub bar and the subtitles already written. Each is a
//! seek or more away on a disk busy with a film, and in the kernel's cache once
//! it has been read.

use std::fs::File;
use std::path::{Path, PathBuf};

use kroma_primitives::language::language_code;
use tokio::sync::Semaphore;
use tokio::task::JoinHandle;

use crate::infra::subtitles::{cache_path, text_tracks};
use crate::model::MediaItem;
use crate::state::SharedState;

const TITLES_AT_ONCE: usize = 2;

static READING: Semaphore = Semaphore::const_new(TITLES_AT_ONCE);

/// Reads them behind the request that is about to offer `item`, the subtitles in
/// `language` first (job `player.ahead`). A title opened while two others are
/// still being read is left to its player.
pub fn read_ahead(state: &SharedState, item: &MediaItem, language: Option<&str>) {
    begin(state, item, language);
}

fn begin(
    state: &SharedState,
    item: &MediaItem,
    language: Option<&str>,
) -> Option<JoinHandle<u64>> {
    let permit = READING.try_acquire().ok()?;
    let (state, item) = (state.clone(), item.clone());
    let language = language.map(str::to_owned);
    Some(tokio::task::spawn_blocking(move || {
        let _permit = permit;
        kroma_perf::job("player.ahead", || {
            read(&files_of(&state, &item, language.as_deref()))
        })
    }))
}

fn files_of(state: &SharedState, item: &MediaItem, language: Option<&str>) -> Vec<PathBuf> {
    let Some(abs) = item.abs_path.as_deref() else {
        return Vec::new();
    };
    let data_dir = &state.config.data_dir;
    let mut inside = text_tracks(data_dir, abs, &item.subtitles);
    let wanted = language.and_then(language_code);
    inside.sort_by_key(|(index, _)| {
        let spoken = item.subtitles[*index].language.as_deref();
        spoken.and_then(language_code) != wanted
    });
    let beside = state.external_subtitles.of(abs).into_iter();
    let beside = beside.map(|found| cache_path(data_dir, &found.path.to_string_lossy(), 0));
    let mut files = state.storyboard.files(item);
    files.extend(inside.into_iter().map(|(_, path)| path));
    files.extend(beside);
    files
}

fn read(files: &[PathBuf]) -> u64 {
    files
        .iter()
        .filter_map(|path| read_through(path).ok())
        .sum()
}

fn read_through(path: &Path) -> std::io::Result<u64> {
    std::io::copy(&mut File::open(path)?, &mut std::io::sink())
}

#[cfg(test)]
mod tests;
