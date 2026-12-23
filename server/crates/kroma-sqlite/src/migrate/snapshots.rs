use std::path::{Path, PathBuf};

use rusqlite::Connection;

/// How many pre-upgrade copies [`migrate`](super::migrate) keeps beside a database.
pub const KEPT_SNAPSHOTS: usize = 2;

#[cfg(target_family = "wasm")]
fn write_snapshot(conn: &Connection, _source: &Path, target: &Path) -> rusqlite::Result<()> {
    conn.snapshot_to(target)
}

#[cfg(not(target_family = "wasm"))]
fn write_snapshot(_conn: &Connection, source: &Path, target: &Path) -> rusqlite::Result<()> {
    Connection::open(source)?
        .execute("VACUUM INTO ?1", [target.to_string_lossy()])
        .map(|_| ())
}

pub(super) fn snapshot(conn: &Connection, path: &Path, version: u32) {
    let target = snapshot_path(path, version);
    let _ = std::fs::remove_file(&target);
    match write_snapshot(conn, path, &target) {
        Ok(()) => {
            #[cfg(not(target_family = "wasm"))]
            crate::private::restrict(&target);
            prune_snapshots(path);
        }
        Err(e) => tracing::warn!(
            "no copy of {} was kept before upgrading it: {e}",
            path.display()
        ),
    }
}

pub(super) fn snapshot_path(path: &Path, version: u32) -> PathBuf {
    let mut name = path.file_name().unwrap_or_default().to_os_string();
    name.push(format!(".pre-v{version}"));
    path.with_file_name(name)
}

pub(crate) fn snapshots_of(path: &Path) -> Vec<PathBuf> {
    let Some(dir) = path.parent() else {
        return Vec::new();
    };
    let prefix = format!(
        "{}.pre-v",
        path.file_name().unwrap_or_default().to_string_lossy()
    );
    let Ok(entries) = std::fs::read_dir(dir) else {
        return Vec::new();
    };
    entries
        .flatten()
        .filter(|e| e.file_name().to_string_lossy().starts_with(&prefix))
        .map(|e| e.path())
        .collect()
}

pub fn prune_snapshots(path: &Path) {
    let mut copies: Vec<(std::time::SystemTime, PathBuf)> = snapshots_of(path)
        .into_iter()
        .filter_map(|copy| Some((std::fs::metadata(&copy).ok()?.modified().ok()?, copy)))
        .collect();
    copies.sort_by_key(|copy| std::cmp::Reverse(copy.0));
    for (_, stale) in copies.into_iter().skip(KEPT_SNAPSHOTS) {
        let _ = std::fs::remove_file(stale);
    }
}
