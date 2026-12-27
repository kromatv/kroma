use std::path::{Path, PathBuf};

use anyhow::Result;
use rusqlite::Connection;

/// How many pre-upgrade copies [`migrate`](super::migrate) keeps beside a database.
pub const KEPT_SNAPSHOTS: usize = 2;

#[cfg(target_family = "wasm")]
pub(super) fn snapshot(conn: &Connection, path: &Path, version: u32) -> Result<()> {
    let target = snapshot_path(path, version);
    let _ = std::fs::remove_file(&target);
    conn.snapshot_to(&target)?;
    prune_snapshots(path);
    Ok(())
}

#[cfg(not(target_family = "wasm"))]
pub(super) fn snapshot(_conn: &Connection, path: &Path, version: u32) -> Result<()> {
    let original = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    copy::copy_database(&original, path, &snapshot_path(path, version))
}

#[cfg(not(target_family = "wasm"))]
pub(crate) mod copy;

pub(super) fn snapshot_path(path: &Path, version: u32) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(format!(".pre-v{version}"));
    path.with_file_name(name)
}

pub(crate) fn snapshots_of(path: &Path) -> Vec<PathBuf> {
    let prefix = format!(
        "{}.pre-v",
        path.file_name().unwrap_or_default().to_string_lossy()
    );
    let Some(Ok(entries)) = path.parent().map(std::fs::read_dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with(&prefix))
        .map(|e| e.path())
        .collect()
}

fn prune_snapshots(path: &Path) {
    let mut copies: Vec<(std::time::SystemTime, PathBuf)> = snapshots_of(path)
        .into_iter()
        .filter_map(|copy| Some((std::fs::metadata(&copy).ok()?.modified().ok()?, copy)))
        .collect();
    copies.sort_by_key(|copy| std::cmp::Reverse(copy.0));
    for (_, stale) in copies.into_iter().skip(KEPT_SNAPSHOTS) {
        let _ = std::fs::remove_file(stale);
    }
}

#[cfg(test)]
mod tests;
