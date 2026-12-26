//! Puts the pictures of a title next to each other on the disk, so that a page
//! needs a few reads for all of them instead of four for each.

use std::path::PathBuf;
use std::time::Duration;

use tokio::task::JoinHandle;

use crate::db;
use crate::infra::image::{cut_files, held_files, left_alone, named_in, put_beside_others};
use crate::services::remote_art::kept_files;
use crate::state::SharedState;

const AFTER_START: Duration = Duration::from_secs(10 * 60);
const AT_ONCE: usize = 16;
const REST: Duration = Duration::from_secs(2);

/// Copies every picture of the library that was not yet put beside the others,
/// title after title, then the provider's kept for the people and search
/// pages, sixteen at a time with a rest in between (job `pictures.beside`). It
/// begins ten minutes after the start, when the disks are quiet again. A
/// picture cut or downloaded later is copied then.
pub fn put_side_by_side(state: &SharedState) -> JoinHandle<()> {
    let state = state.clone();
    tokio::spawn(async move {
        tokio::time::sleep(AFTER_START).await;
        let library = state.clone();
        let left = tokio::task::spawn_blocking(move || left_over(&library)).await;
        for some in left.unwrap_or_default().chunks(AT_ONCE) {
            let (data_dir, some) = (state.config.data_dir.clone(), some.to_vec());
            let copy = move || {
                some.iter()
                    .for_each(|path| put_beside_others(&data_dir, path))
            };
            let copying = || kroma_perf::job("pictures.beside", copy);
            let _ = tokio::task::spawn_blocking(copying).await;
            tokio::time::sleep(REST).await;
        }
    })
}

fn left_over(state: &SharedState) -> Vec<PathBuf> {
    let data_dir = &state.config.data_dir;
    let mut files = Vec::new();
    let named = db::each_naming_pictures(&state.db, |title| {
        files.extend(named_in(title).flat_map(|name| held_files(data_dir, name)));
    });
    if let Err(error) = named {
        tracing::warn!("the pictures of the library could not be listed: {error:#}");
    }
    files.extend(cut_files(data_dir));
    files.extend(kept_files(data_dir));
    left_alone(data_dir, files)
}

#[cfg(test)]
mod tests;
