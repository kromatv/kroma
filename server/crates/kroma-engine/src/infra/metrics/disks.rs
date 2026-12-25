//! Mounted volumes, for the storage page and the dashboard's disk figures.

use std::collections::HashSet;
use std::sync::{Mutex, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use sysinfo::Disks;

/// One mounted volume's usage.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskInfo {
    pub name: String,
    pub mount: String,
    pub fs: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub available_bytes: u64,
}

/// Read all mounted volumes (deduped by mount point), largest first. Enumerating
/// + statfs'ing every mount is comparatively expensive on a NAS with many
///   volumes, and usage moves slowly, so results are cached for a short window
///   (the storage page and dashboard poll this endpoint repeatedly).
#[tracing::instrument(level = "trace", skip_all)]
pub fn read_disks() -> Vec<DiskInfo> {
    static CACHE: Mutex<Option<(Instant, Vec<DiskInfo>)>> = Mutex::new(None);
    const TTL: Duration = Duration::from_secs(15);

    let mut cache = CACHE.lock().unwrap_or_else(PoisonError::into_inner);
    let kept = cache.take().filter(|(at, _)| at.elapsed() < TTL);
    let (_, disks) = cache.insert(kept.unwrap_or_else(|| (Instant::now(), read_disks_uncached())));
    disks.clone()
}

fn read_disks_uncached() -> Vec<DiskInfo> {
    let disks = Disks::new_with_refreshed_list();
    distinct(disks.list().iter().map(|disk| DiskInfo {
        name: disk.name().to_string_lossy().into_owned(),
        mount: disk.mount_point().to_string_lossy().into_owned(),
        fs: disk.file_system().to_string_lossy().into_owned(),
        total_bytes: disk.total_space(),
        used_bytes: disk.total_space().saturating_sub(disk.available_space()),
        available_bytes: disk.available_space(),
    }))
}

fn distinct(disks: impl Iterator<Item = DiskInfo>) -> Vec<DiskInfo> {
    let mut seen = HashSet::new();
    let mut kept: Vec<DiskInfo> = disks
        .filter(|disk| disk.total_bytes > 0 && seen.insert(disk.mount.clone()))
        .collect();
    kept.sort_by_key(|disk| std::cmp::Reverse(disk.total_bytes));
    kept
}

#[cfg(test)]
mod tests {
    use super::*;

    fn disk(name: &str, mount: &str, total_bytes: u64) -> DiskInfo {
        DiskInfo {
            name: name.into(),
            mount: mount.into(),
            fs: "ext4".into(),
            total_bytes,
            used_bytes: 0,
            available_bytes: total_bytes,
        }
    }

    #[test]
    fn a_mount_is_listed_once_the_largest_first_and_never_one_that_holds_nothing() {
        let found = [
            disk("sda", "/", 10),
            disk("proc", "/proc", 0),
            disk("sda", "/", 10),
            disk("sdb", "/films", 90),
        ];

        let mounts: Vec<String> = distinct(found.into_iter())
            .into_iter()
            .map(|disk| disk.mount)
            .collect();

        assert_eq!(mounts, ["/films", "/"]);
    }

    #[test]
    fn the_disks_of_this_machine_add_up_and_are_read_once_in_fifteen_seconds() {
        let (first, second) = (read_disks(), read_disks());

        assert!(
            first
                .iter()
                .all(|disk| disk.used_bytes + disk.available_bytes == disk.total_bytes)
        );
        let free = |disks: &[DiskInfo]| {
            disks
                .iter()
                .map(|disk| disk.available_bytes)
                .collect::<Vec<_>>()
        };
        assert_eq!(free(&first), free(&second));
    }
}
