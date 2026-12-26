use std::path::{Path, PathBuf};

use tokio::sync::Semaphore;
use tokio::task::JoinHandle;

use super::pack::read_together;
use super::sized::held_files;
use super::PUBLIC_PREFIX;

const PICTURES: usize = 60;
const READERS: usize = 8;
const ANSWERS_AT_ONCE: usize = 4;

static READING: Semaphore = Semaphore::const_new(ANSWERS_AT_ONCE);

/// Reads the first pictures `answer` names, the JSON of a page, into the
/// kernel's cache behind it (job `pictures.ahead`): the client asks for them
/// once it has drawn the page, and each is several waits for a busy disk. An
/// answer sent while four others are being read is left to its client.
pub fn read_named_ahead(data_dir: &Path, answer: &str) {
    begin(data_dir, answer);
}

fn begin(data_dir: &Path, answer: &str) -> Option<JoinHandle<u64>> {
    let names = first_named_in(answer);
    if names.is_empty() {
        return None;
    }
    let permit = READING.try_acquire().ok()?;
    let files: Vec<PathBuf> = names
        .into_iter()
        .flat_map(|name| held_files(data_dir, name))
        .collect();
    let data_dir = data_dir.to_path_buf();
    Some(tokio::task::spawn_blocking(move || {
        let _permit = permit;
        kroma_perf::job("pictures.ahead", || {
            read_together(&data_dir, &files, READERS)
        })
    }))
}

/// The names of the cached pictures `answer` holds the path of, in its order
/// and as often as it does.
pub fn named_in(answer: &str) -> impl Iterator<Item = &str> {
    answer.match_indices(PUBLIC_PREFIX).filter_map(|(at, _)| {
        let from = &answer[at + PUBLIC_PREFIX.len()..];
        let name = &from[..from.find(['"', '?', '\\'])?];
        Some(name).filter(|name| !name.is_empty() && !name.contains('/'))
    })
}

fn first_named_in(answer: &str) -> Vec<&str> {
    let mut names = Vec::new();
    for name in named_in(answer) {
        if !names.contains(&name) {
            names.push(name);
        }
        if names.len() == PICTURES {
            break;
        }
    }
    names
}

#[cfg(test)]
mod tests;
