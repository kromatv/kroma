use std::collections::{BTreeMap, BTreeSet};
use std::path::Path;

use serde::{Deserialize, Serialize};

use crate::disks::{self, DiskUse, Disks};
use crate::ring::Ring;

const KIB: u64 = 1024;
const READINGS_KEPT: usize = 24 * 60;

/// This process's memory as the kernel counts it.
#[derive(Clone, Debug, Default, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProcessMemory {
    pub resident_bytes: u64,
    pub swapped_bytes: u64,
    pub peak_resident_bytes: u64,
    pub threads: u64,
}

impl ProcessMemory {
    /// Reads a `/proc/<pid>/status` text. A kernel without swap reads none
    /// swapped; one without the other lines reads `None`.
    pub fn of_status(status: &str) -> Option<ProcessMemory> {
        Some(ProcessMemory {
            resident_bytes: field(status, "VmRSS:")? * KIB,
            swapped_bytes: field(status, "VmSwap:").unwrap_or(0) * KIB,
            peak_resident_bytes: field(status, "VmHWM:")? * KIB,
            threads: field(status, "Threads:")?,
        })
    }
}

/// What SQLite holds on the heap of this process, now and at its peak, in bytes.
pub fn sqlite_held() -> (u64, u64) {
    // SAFETY: both read SQLite's own counters and take no pointer.
    let (used, peak) = unsafe {
        (
            rusqlite::ffi::sqlite3_memory_used(),
            rusqlite::ffi::sqlite3_memory_highwater(0),
        )
    };
    (used.cast_unsigned(), peak.cast_unsigned())
}

/// The kernel's running counts at one moment: this process's memory, major
/// faults and disk traffic, and the machine's memory left, pages swapped in and
/// disks.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Counted {
    pub process: ProcessMemory,
    pub major_faults: u64,
    pub available_bytes: u64,
    pub swap_ins: u64,
    pub read_bytes: u64,
    pub written_bytes: u64,
    pub disks: BTreeMap<String, DiskUse>,
}

pub(crate) struct ProcFiles {
    pub status: String,
    pub stat: String,
    pub meminfo: String,
    pub vmstat: String,
    pub io: String,
    pub diskstats: String,
    pub whole_disks: BTreeSet<String>,
}

impl Counted {
    /// Reads them from `/proc`: `None` on a system without it. Disk counts the
    /// kernel does not give read 0.
    pub fn now() -> Option<Counted> {
        let read = |path: &str| std::fs::read_to_string(path).ok();
        Counted::of(&ProcFiles {
            status: read("/proc/self/status")?,
            stat: read("/proc/self/stat")?,
            meminfo: read("/proc/meminfo")?,
            vmstat: read("/proc/vmstat")?,
            io: read("/proc/self/io").unwrap_or_default(),
            diskstats: read("/proc/diskstats").unwrap_or_default(),
            whole_disks: disks::whole_disks(Path::new("/sys/block")),
        })
    }

    pub(crate) fn of(files: &ProcFiles) -> Option<Counted> {
        Some(Counted {
            process: ProcessMemory::of_status(&files.status)?,
            major_faults: major_faults(&files.stat)?,
            available_bytes: field(&files.meminfo, "MemAvailable:")? * KIB,
            swap_ins: field(&files.vmstat, "pswpin ").unwrap_or(0),
            read_bytes: field(&files.io, "read_bytes:").unwrap_or(0),
            written_bytes: field(&files.io, "write_bytes:").unwrap_or(0),
            disks: disks::counted(&files.diskstats, &files.whole_disks),
        })
    }
}

/// One minute of the memory timeline. The faults, the swap-ins and the disk
/// traffic count since the reading before: they read 0 on the first, which
/// names no disk.
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryReading {
    pub at_ms: i64,
    pub resident_bytes: u64,
    pub swapped_bytes: u64,
    pub major_faults: u64,
    pub machine_available_bytes: u64,
    pub machine_swap_ins: u64,
    pub read_bytes: u64,
    pub written_bytes: u64,
    pub machine_disks: BTreeMap<String, DiskUse>,
    pub held: BTreeMap<String, u64>,
}

#[derive(Default)]
pub(crate) struct Timeline {
    readings: Ring<MemoryReading, READINGS_KEPT>,
    last: Option<Counted>,
}

impl Timeline {
    pub(crate) fn push(&mut self, at_ms: i64, counted: &Counted, held: Vec<(String, u64)>) {
        let before = self.last.replace(counted.clone());
        let since = |count: fn(&Counted) -> u64| {
            let before = before.as_ref().map_or(count(counted), count);
            count(counted).saturating_sub(before)
        };
        self.readings.push(MemoryReading {
            at_ms,
            resident_bytes: counted.process.resident_bytes,
            swapped_bytes: counted.process.swapped_bytes,
            major_faults: since(|c| c.major_faults),
            machine_available_bytes: counted.available_bytes,
            machine_swap_ins: since(|c| c.swap_ins),
            read_bytes: since(|c| c.read_bytes),
            written_bytes: since(|c| c.written_bytes),
            machine_disks: before.as_ref().map_or_else(Disks::new, |before| {
                disks::used_since(&counted.disks, &before.disks)
            }),
            held: held.into_iter().collect(),
        });
    }

    pub(crate) fn since(&self, since_ms: i64) -> Vec<MemoryReading> {
        let readings = self.readings.iter();
        readings
            .skip_while(|r| r.at_ms < since_ms)
            .cloned()
            .collect()
    }

    pub(crate) fn take_unsaved(&mut self) -> Vec<MemoryReading> {
        self.readings.take_unsaved()
    }
}

fn field(text: &str, name: &str) -> Option<u64> {
    text.lines().find_map(|line| {
        line.strip_prefix(name)?
            .split_whitespace()
            .next()?
            .parse()
            .ok()
    })
}

fn major_faults(stat: &str) -> Option<u64> {
    let (_, after_name) = stat.rsplit_once(')')?;
    after_name.split_whitespace().nth(9)?.parse().ok()
}

#[cfg(test)]
mod tests;
