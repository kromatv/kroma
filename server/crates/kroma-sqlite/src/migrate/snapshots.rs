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
    drafted(path, version)?.keep()
}

#[cfg(not(target_family = "wasm"))]
pub(super) fn drafted(path: &Path, version: u32) -> Result<copy::Draft> {
    let original = Connection::open_with_flags(path, rusqlite::OpenFlags::SQLITE_OPEN_READ_WRITE)?;
    copy::Draft::of(&original, path, &snapshot_path(path, version))
}

#[cfg(not(target_family = "wasm"))]
pub(crate) mod copy;

pub(super) fn snapshot_path(path: &Path, version: u32) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(format!(".pre-v{version}"));
    path.with_file_name(name)
}

pub(crate) fn snapshots_of(path: &Path) -> Vec<PathBuf> {
    beside(path, "pre-v").into_iter().map(|(_, copy)| copy).collect()
}

pub(crate) fn beside(path: &Path, marker: &str) -> Vec<(String, PathBuf)> {
    let name = path.file_name().unwrap_or_default().to_string_lossy();
    let prefix = format!("{name}.{marker}");
    let marked = |entry: std::fs::DirEntry| {
        let name = entry.file_name();
        let version = name.to_string_lossy().strip_prefix(&prefix)?.to_owned();
        Some((version, entry.path()))
    };
    let folder = path.parent().into_iter().flat_map(std::fs::read_dir);
    folder.flatten().flatten().filter_map(marked).collect()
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
