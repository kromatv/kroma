use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use serde::{Deserialize, Serialize};

const SECTOR_BYTES: u64 = 512;

/// What one disk of the machine did: the bytes and requests it finished, how
/// long those requests waited for it in all, and how long it had any to serve.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskUse {
    pub read_bytes: u64,
    pub written_bytes: u64,
    pub requests: u64,
    pub waited_ms: u64,
    pub busy_ms: u64,
}

impl DiskUse {
    fn since(self, before: DiskUse) -> DiskUse {
        DiskUse {
            read_bytes: self.read_bytes.saturating_sub(before.read_bytes),
            written_bytes: self.written_bytes.saturating_sub(before.written_bytes),
            requests: self.requests.saturating_sub(before.requests),
            waited_ms: self.waited_ms.saturating_sub(before.waited_ms),
            busy_ms: self.busy_ms.saturating_sub(before.busy_ms),
        }
    }
}

pub(crate) type Disks = BTreeMap<String, DiskUse>;

pub(crate) fn whole_disks(blocks: &Path) -> BTreeSet<String> {
    let entries = std::fs::read_dir(blocks).into_iter().flatten().flatten();
    entries
        .filter(|entry| entry.path().join("device").exists())
        .filter_map(|entry| entry.file_name().into_string().ok())
        .collect()
}

pub(crate) fn counted(diskstats: &str, whole: &BTreeSet<String>) -> Disks {
    let lines = diskstats.lines().filter_map(of_line);
    lines.filter(|(name, _)| whole.contains(name)).collect()
}

pub(crate) fn used_since(now: &Disks, before: &Disks) -> Disks {
    now.iter()
        .filter_map(|(name, disk)| Some((name.clone(), disk.since(*before.get(name)?))))
        .collect()
}

fn of_line(line: &str) -> Option<(String, DiskUse)> {
    let mut words = line.split_whitespace().skip(2);
    let name = words.next()?.to_string();
    let counts: Vec<u64> = words.map_while(|word| word.parse().ok()).collect();
    let &[reads, _, sectors_read, reading_ms, writes, _, sectors_written, writing_ms, _, busy_ms, ..] =
        counts.as_slice()
    else {
        return None;
    };
    let disk = DiskUse {
        read_bytes: sectors_read * SECTOR_BYTES,
        written_bytes: sectors_written * SECTOR_BYTES,
        requests: reads + writes,
        waited_ms: reading_ms + writing_ms,
        busy_ms,
    };
    Some((name, disk))
}

#[cfg(test)]
mod tests {
    use super::{counted, used_since, whole_disks, DiskUse, Disks};

    const DISKSTATS: &str = "   8       0 sda 100 7 2048 300 50 9 4096 700 1 900 1000\n   8       1 sda1 90 7 2000 290 40 9 4000 690 0 890 990\n   9       2 md2 150 0 6144 0 60 0 8192 0 0 0 0\n";

    fn disk(requests: u64, busy_ms: u64) -> DiskUse {
        DiskUse {
            requests,
            busy_ms,
            ..DiskUse::default()
        }
    }

    #[test]
    fn a_whole_disk_is_counted_and_its_partitions_and_arrays_are_not() {
        let disks = counted(DISKSTATS, &["sda".to_string()].into());

        let sda = DiskUse {
            read_bytes: 2048 * 512,
            written_bytes: 4096 * 512,
            requests: 150,
            waited_ms: 1000,
            busy_ms: 900,
        };
        assert_eq!(disks, Disks::from([("sda".to_string(), sda)]));
    }

    #[test]
    fn a_line_cut_short_counts_no_disk() {
        let disks = counted("   8       0 sda 100 7 2048", &["sda".to_string()].into());

        assert_eq!(disks, Disks::new());
    }

    #[test]
    fn a_whole_disk_is_a_block_device_with_hardware_behind_it() {
        let blocks = kroma_testing::temp_dir("perf-blocks");
        std::fs::create_dir_all(blocks.path().join("sda/device")).unwrap();
        std::fs::create_dir_all(blocks.path().join("md2")).unwrap();

        let whole = whole_disks(blocks.path());

        assert_eq!(whole, ["sda".to_string()].into());
    }

    #[test]
    fn a_disk_plugged_in_since_the_reading_before_waits_for_the_next_one() {
        let before = Disks::from([("sda".to_string(), disk(100, 40))]);
        let now = Disks::from([
            ("sda".to_string(), disk(130, 65)),
            ("sdb".to_string(), disk(9, 9)),
        ]);

        let used = used_since(&now, &before);

        assert_eq!(used, Disks::from([("sda".to_string(), disk(30, 25))]));
    }

    #[test]
    fn a_count_the_kernel_started_over_reads_as_nothing_done() {
        let before = Disks::from([("sda".to_string(), disk(100, 40))]);
        let now = Disks::from([("sda".to_string(), disk(3, 1))]);

        let used = used_since(&now, &before);

        assert_eq!(used["sda"], DiskUse::default());
    }
}
