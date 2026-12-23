use super::*;

const STATUS: &str = "Name:\tkroma-server\nVmHWM:\t 1018096 kB\nVmRSS:\t  770940 kB\nVmSwap:\t  431516 kB\nThreads:\t86\n";
const STAT: &str =
    "4242 (kroma server) S 1 4242 4242 0 -1 4194560 912345 0 30329 0 120 80 0 0 20 0 58 0";
const MEMINFO: &str =
    "MemTotal:        1876544 kB\nMemFree:           61200 kB\nMemAvailable:     402112 kB\n";
const VMSTAT: &str = "pgpgin 120\npswpin 5120\npswpout 9000\n";
const IO: &str = "rchar: 9\nwchar: 9\nsyscr: 1\nsyscw: 1\nread_bytes: 8192\nwrite_bytes: 4096\ncancelled_write_bytes: 7\n";
const DISKSTATS: &str = "   8       0 sda 100 7 2048 300 50 9 4096 700 1 900 1000\n";

fn files() -> ProcFiles {
    ProcFiles {
        status: STATUS.into(),
        stat: STAT.into(),
        meminfo: MEMINFO.into(),
        vmstat: VMSTAT.into(),
        io: IO.into(),
        diskstats: DISKSTATS.into(),
        whole_disks: ["sda".to_string()].into(),
    }
}

fn counted(major_faults: u64, swap_ins: u64) -> Counted {
    Counted {
        major_faults,
        swap_ins,
        ..Counted::of(&files()).unwrap()
    }
}

#[test]
fn the_process_reads_its_resident_swapped_and_peak_memory_in_bytes() {
    let process = ProcessMemory::of_status(STATUS);

    assert_eq!(
        process,
        Some(ProcessMemory {
            resident_bytes: 770_940 * 1024,
            swapped_bytes: 431_516 * 1024,
            peak_resident_bytes: 1_018_096 * 1024,
            threads: 86,
        })
    );
}

#[test]
fn a_kernel_without_swap_reads_none_swapped() {
    let without_swap = STATUS.replace("VmSwap:\t  431516 kB\n", "");

    let process = ProcessMemory::of_status(&without_swap);

    assert_eq!(process.map(|p| p.swapped_bytes), Some(0));
}

#[test]
fn a_status_without_resident_memory_reads_as_unknown() {
    let process = ProcessMemory::of_status("Name:\tkroma-server\n");

    assert_eq!(process, None);
}

#[test]
fn the_kernel_counts_the_major_faults_of_a_process_whose_name_holds_a_space() {
    let counted = Counted::of(&files()).unwrap();

    assert_eq!(counted.major_faults, 30_329);
    assert_eq!(counted.available_bytes, 402_112 * 1024);
    assert_eq!(counted.swap_ins, 5_120);
    assert_eq!(counted.process.resident_bytes, 770_940 * 1024);
    assert_eq!((counted.read_bytes, counted.written_bytes), (8_192, 4_096));
    assert_eq!(counted.disks["sda"].requests, 150);
}

#[test]
fn a_stat_cut_short_reads_as_unknown() {
    let short = ProcFiles {
        stat: "4242 (kroma) S 1 4242".into(),
        ..files()
    };

    assert_eq!(Counted::of(&short), None);
}

#[test]
fn a_kernel_that_hides_the_disks_reads_nothing_moved() {
    let hidden = ProcFiles {
        io: String::new(),
        diskstats: String::new(),
        ..files()
    };

    let counted = Counted::of(&hidden).unwrap();

    assert_eq!((counted.read_bytes, counted.written_bytes), (0, 0));
    assert!(counted.disks.is_empty());
}

#[test]
fn this_process_is_counted_where_the_kernel_has_a_proc() {
    let counted = Counted::now();

    assert_eq!(counted.is_some(), cfg!(target_os = "linux"));
}

#[test]
fn sqlite_never_holds_more_than_its_peak() {
    let (bytes, peak) = sqlite_held();

    assert!(bytes <= peak);
}

#[test]
fn a_reading_counts_the_faults_and_swap_ins_since_the_one_before() {
    let mut timeline = Timeline::default();

    timeline.push(1_000, &counted(30_000, 5_000), Vec::new());
    timeline.push(61_000, &counted(30_329, 5_120), vec![("modules".into(), 7)]);

    let readings = timeline.since(0);
    assert_eq!(
        readings.iter().map(|r| r.major_faults).collect::<Vec<_>>(),
        vec![0, 329]
    );
    assert_eq!(readings[1].machine_swap_ins, 120);
    assert_eq!(readings[1].machine_available_bytes, 402_112 * 1024);
    assert_eq!(readings[1].held, [("modules".to_string(), 7)].into());
}

#[test]
fn a_reading_counts_what_the_process_and_the_disks_moved_since_the_one_before() {
    let mut timeline = Timeline::default();
    let first = Counted::of(&files()).unwrap();
    let mut second = Counted {
        read_bytes: first.read_bytes + 100,
        written_bytes: first.written_bytes + 200,
        ..first.clone()
    };
    second.disks.get_mut("sda").unwrap().waited_ms += 11_000;

    timeline.push(1_000, &first, Vec::new());
    timeline.push(61_000, &second, Vec::new());

    let readings = timeline.since(0);
    assert_eq!((readings[0].read_bytes, readings[0].written_bytes), (0, 0));
    assert!(readings[0].machine_disks.is_empty());
    assert_eq!(
        (readings[1].read_bytes, readings[1].written_bytes),
        (100, 200)
    );
    let waited = DiskUse {
        waited_ms: 11_000,
        ..DiskUse::default()
    };
    assert_eq!(
        readings[1].machine_disks,
        [("sda".to_string(), waited)].into()
    );
}

#[test]
fn a_store_takes_each_reading_once() {
    let mut timeline = Timeline::default();
    timeline.push(1_000, &counted(0, 0), Vec::new());
    timeline.take_unsaved();
    timeline.push(61_000, &counted(0, 0), Vec::new());

    let taken: Vec<i64> = timeline.take_unsaved().iter().map(|r| r.at_ms).collect();

    assert_eq!(taken, vec![61_000]);
    assert!(timeline.take_unsaved().is_empty());
}

#[test]
fn the_timeline_keeps_the_last_day_and_answers_from_a_moment_on() {
    let mut timeline = Timeline::default();

    for minute in 0..=READINGS_KEPT {
        let at_ms = i64::try_from(minute).unwrap() * 60_000;
        timeline.push(at_ms, &counted(0, 0), Vec::new());
    }

    assert_eq!(timeline.since(0).len(), READINGS_KEPT);
    assert_eq!(timeline.since(0)[0].at_ms, 60_000);
    assert_eq!(timeline.since(30 * 60_000).len(), READINGS_KEPT - 29);
    assert_eq!(timeline.take_unsaved().len(), READINGS_KEPT);
}

#[test]
fn a_reading_reads_back_as_it_was_written() {
    let reading = MemoryReading {
        at_ms: 1,
        resident_bytes: 2,
        swapped_bytes: 3,
        major_faults: 4,
        machine_available_bytes: 5,
        machine_swap_ins: 6,
        read_bytes: 9,
        written_bytes: 10,
        machine_disks: [("sda".into(), DiskUse::default())].into(),
        held: [("sqlite".into(), 7), ("modules".into(), 8)].into(),
    };

    let json = serde_json::to_value(&reading).unwrap();

    assert_eq!(
        json["held"],
        serde_json::json!({ "sqlite": 7, "modules": 8 })
    );
    assert_eq!(json["machineSwapIns"], 6);
    assert_eq!(json["majorFaults"], 4);
    assert_eq!(json["machineDisks"]["sda"]["waitedMs"], 0);
    assert_eq!(
        serde_json::from_value::<MemoryReading>(json).unwrap(),
        reading
    );
}
