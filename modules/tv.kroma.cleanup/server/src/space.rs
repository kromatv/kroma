//! What removing a file gives back to its disk.

use std::collections::HashMap;
use std::path::PathBuf;

use kroma::prelude::*;

use crate::disk;

/// One file of a film or an episode.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct File {
    pub item: String,
    pub path: PathBuf,
    pub size: i64,
}

/// The files of `items`, every edition of each, by item.
pub async fn files_of(ctx: &Ctx, items: &[String]) -> Result<HashMap<String, Vec<File>>> {
    let sql = "SELECT item_id AS item, abs_path AS path, COALESCE(size, 0) AS size FROM files \
               WHERE item_id IN ({listed}) ORDER BY abs_path";
    let files: Vec<File> = ctx.db().all_among(sql, items).await?;
    let mut by_item: HashMap<String, Vec<File>> = HashMap::new();
    for file in files {
        by_item.entry(file.item.clone()).or_default().push(file);
    }
    Ok(by_item)
}

/// What the files of one title take, and what the disk gets back once they
/// leave the bin: nothing for a file another name still holds.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub struct Space {
    pub size: i64,
    pub frees: i64,
}

/// Measures `files` on the disk, `None` when none of them is there.
pub fn taken_by(files: &[File]) -> Option<Space> {
    let mut space = None;
    for file in files {
        let Ok(names) = disk::names_of(&file.path) else {
            continue;
        };
        let so_far: &mut Space = space.get_or_insert_default();
        so_far.size += file.size;
        if names == 1 {
            so_far.frees += file.size;
        }
    }
    space
}
