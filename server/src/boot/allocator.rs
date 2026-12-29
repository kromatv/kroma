//! What the server frees goes back to the system within seconds: on a small
//! NAS it is room for the kernel's cache instead of pages to swap out.

use std::ffi::CStr;
use std::ptr::null_mut;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use tikv_jemalloc_sys::mallctl;

/// Read by jemalloc before `main`, under this name. Four arenas and not one
/// for every few threads, because the free pages of an arena serve only it.
#[unsafe(export_name = "_rjem_malloc_conf")]
pub static SETTINGS: &[u8] = b"narenas:4,dirty_decay_ms:1000,muzzy_decay_ms:0,thp:never\0";

const EVERY: Duration = Duration::from_secs(1);
const RETURN_PAGES_OF_EVERY_ARENA: &CStr = c"arena.4096.decay";

static PEAK: AtomicUsize = AtomicUsize::new(0);

/// Start the thread that has jemalloc return, every second, the pages free for
/// longer than that. By itself it does so only while threads allocate.
pub fn spawn_returner() {
    let spawned = std::thread::Builder::new()
        .name("kroma-mem-return".into())
        .spawn(|| loop {
            std::thread::sleep(EVERY);
            held();
            return_pages();
        });
    let _ = spawned.inspect_err(|error| tracing::warn!("the thread that returns freed memory did not start: {error}"));
}

fn return_pages() {
    // SAFETY: this control reads and writes no value.
    unsafe { mallctl(RETURN_PAGES_OF_EVERY_ARENA.as_ptr(), null_mut(), null_mut(), null_mut(), 0) };
}

/// What jemalloc holds from the system, now and at its peak, in bytes.
pub fn held() -> (usize, usize) {
    count_again();
    let now = size(c"stats.resident");
    (now, PEAK.fetch_max(now, Ordering::Relaxed).max(now))
}

fn count_again() {
    let mut epoch = 1_u64;
    // SAFETY: the control takes a u64, which outlives the call.
    unsafe { mallctl(c"epoch".as_ptr(), null_mut(), null_mut(), (&raw mut epoch).cast(), size_of::<u64>()) };
}

fn size(control: &CStr) -> usize {
    let mut bytes = 0_usize;
    let mut length = size_of::<usize>();
    // SAFETY: jemalloc writes at most `length` bytes into `bytes`, and both outlive the call.
    unsafe { mallctl(control.as_ptr(), (&raw mut bytes).cast(), &raw mut length, null_mut(), 0) };
    bytes
}

#[cfg(test)]
mod tests {
    use super::*;

    const FREED: usize = 256 * 1024 * 1024;

    #[test]
    fn jemalloc_starts_with_the_settings_of_this_file() {
        assert_eq!(size(c"opt.dirty_decay_ms"), 1000);
        assert_eq!(size(c"opt.muzzy_decay_ms"), 0);
    }

    #[test]
    fn freed_memory_goes_back_to_the_system() {
        let blocks: Vec<Vec<u8>> = (0..FREED / 4096).map(|_| vec![1; 4096]).collect();
        let (used, _) = held();

        drop(blocks);
        std::thread::sleep(2 * EVERY);
        return_pages();
        let (after, peak) = held();

        assert!(after + FREED / 2 < used, "{used} then {after}");
        assert!(peak >= used, "{used} against a peak of {peak}");
    }
}
