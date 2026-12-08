use super::*;

const STATUS: &str = "Name:\tkroma-server\nVmHWM:\t 1018096 kB\nVmRSS:\t  770940 kB\nVmSwap:\t  431516 kB\nThreads:\t86\n";
const STAT: &str =
    "4242 (kroma server) S 1 4242 4242 0 -1 4194560 912345 0 30329 0 120 80 0 0 20 0 58 0";
const MEMINFO: &str =
    "MemTotal:        1876544 kB\nMemFree:           61200 kB\nMemAvailable:     402112 kB\n";
const VMSTAT: &str = "pgpgin 120\npswpin 5120\npswpout 9000\n";

fn files() -> ProcFiles {
    ProcFiles {
        status: STATUS.into(),
        stat: STAT.into(),
        meminfo: MEMINFO.into(),
        vmstat: VMSTAT.into(),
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
    assert_eq!(readings[1].held, vec![("modules".to_string(), 7)]);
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
}

#[test]
fn what_holds_the_memory_is_written_as_one_object() {
    let reading = MemoryReading {
        at_ms: 1,
        resident_bytes: 2,
        swapped_bytes: 3,
        major_faults: 4,
        machine_available_bytes: 5,
        machine_swap_ins: 6,
        held: vec![("sqlite".into(), 7), ("modules".into(), 8)],
    };

    let json = serde_json::to_value(&reading).unwrap();

    assert_eq!(
        json["held"],
        serde_json::json!({ "sqlite": 7, "modules": 8 })
    );
    assert_eq!(json["machineSwapIns"], 6);
    assert_eq!(json["majorFaults"], 4);
}
