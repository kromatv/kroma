use std::collections::VecDeque;

use serde::{Serialize, Serializer};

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
    (
        u64::try_from(used).unwrap_or(0),
        u64::try_from(peak).unwrap_or(0),
    )
}

/// The kernel's running counts at one moment: this process's memory and major
/// faults, and the memory the machine has left and the pages it swapped in.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Counted {
    pub process: ProcessMemory,
    pub major_faults: u64,
    pub available_bytes: u64,
    pub swap_ins: u64,
}

pub(crate) struct ProcFiles {
    pub status: String,
    pub stat: String,
    pub meminfo: String,
    pub vmstat: String,
}

impl Counted {
    /// Reads them from `/proc`: `None` on a system without it.
    pub fn now() -> Option<Counted> {
        let read = |path: &str| std::fs::read_to_string(path).ok();
        Counted::of(&ProcFiles {
            status: read("/proc/self/status")?,
            stat: read("/proc/self/stat")?,
            meminfo: read("/proc/meminfo")?,
            vmstat: read("/proc/vmstat")?,
        })
    }

    pub(crate) fn of(files: &ProcFiles) -> Option<Counted> {
        Some(Counted {
            process: ProcessMemory::of_status(&files.status)?,
            major_faults: major_faults(&files.stat)?,
            available_bytes: field(&files.meminfo, "MemAvailable:")? * KIB,
            swap_ins: field(&files.vmstat, "pswpin ").unwrap_or(0),
        })
    }
}

/// One minute of the memory timeline. The faults and swap-ins count since the
/// reading before, and read 0 on the first.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MemoryReading {
    pub at_ms: i64,
    pub resident_bytes: u64,
    pub swapped_bytes: u64,
    pub major_faults: u64,
    pub machine_available_bytes: u64,
    pub machine_swap_ins: u64,
    #[serde(serialize_with = "as_map")]
    pub held: Vec<(String, u64)>,
}

#[derive(Default)]
pub(crate) struct Timeline {
    readings: VecDeque<MemoryReading>,
    last: Option<(u64, u64)>,
}

impl Timeline {
    pub(crate) fn push(&mut self, at_ms: i64, counted: &Counted, held: Vec<(String, u64)>) {
        let (faults, swap_ins) = self.last.map_or((0, 0), |(faults, swap_ins)| {
            (
                counted.major_faults.saturating_sub(faults),
                counted.swap_ins.saturating_sub(swap_ins),
            )
        });
        self.last = Some((counted.major_faults, counted.swap_ins));
        if self.readings.len() == READINGS_KEPT {
            self.readings.pop_front();
        }
        self.readings.push_back(MemoryReading {
            at_ms,
            resident_bytes: counted.process.resident_bytes,
            swapped_bytes: counted.process.swapped_bytes,
            major_faults: faults,
            machine_available_bytes: counted.available_bytes,
            machine_swap_ins: swap_ins,
            held,
        });
    }

    pub(crate) fn since(&self, since_ms: i64) -> Vec<MemoryReading> {
        let first = self.readings.partition_point(|r| r.at_ms < since_ms);
        self.readings.range(first..).cloned().collect()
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

fn as_map<S: Serializer>(held: &[(String, u64)], serializer: S) -> Result<S::Ok, S::Error> {
    serializer.collect_map(held.iter().map(|(name, bytes)| (name, bytes)))
}

#[cfg(test)]
mod tests;
