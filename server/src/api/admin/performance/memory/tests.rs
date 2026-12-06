use super::{Process, process_of};

const STATUS: &str = "Name:\tkroma-server\nVmHWM:\t 1018096 kB\nVmRSS:\t  770940 kB\nVmSwap:\t  431516 kB\nThreads:\t86\n";

#[test]
fn the_process_reads_its_resident_swapped_and_peak_memory_in_bytes() {
    let process = process_of(STATUS);

    assert_eq!(
        process,
        Some(Process {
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

    let process = process_of(&without_swap);

    assert_eq!(process.map(|p| p.swapped_bytes), Some(0));
}

#[test]
fn a_status_without_resident_memory_reads_as_unknown() {
    let process = process_of("Name:\tkroma-server\n");

    assert_eq!(process, None);
}
