use std::path::{Path, PathBuf};

use tokio::sync::Semaphore;
use tokio::task::JoinHandle;

use super::sized::held_files;
use super::PUBLIC_PREFIX;
use crate::infra::read_through::read_through;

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
    let names = named_in(answer);
    if names.is_empty() {
        return None;
    }
    let permit = READING.try_acquire().ok()?;
    let files: Vec<PathBuf> = names
        .into_iter()
        .flat_map(|name| held_files(data_dir, name))
        .collect();
    Some(tokio::task::spawn_blocking(move || {
        let _permit = permit;
        kroma_perf::job("pictures.ahead", || read_through(&files, READERS))
    }))
}

fn named_in(answer: &str) -> Vec<&str> {
    let mut names = Vec::new();
    for (at, _) in answer.match_indices(PUBLIC_PREFIX) {
        let from = &answer[at + PUBLIC_PREFIX.len()..];
        let name = &from[..from.find(['"', '?', '\\']).unwrap_or(0)];
        if name.is_empty() || name.contains('/') || names.contains(&name) {
            continue;
        }
        names.push(name);
        if names.len() == PICTURES {
            break;
        }
    }
    names
}

#[cfg(test)]
mod tests;
