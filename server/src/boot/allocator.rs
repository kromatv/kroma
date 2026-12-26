//! mimalloc returns a freed page to the system only when a later allocation
//! comes round to it, so what a compile or a burst of calls freed can stay
//! resident for minutes, long enough to be swapped out on a small NAS.

use std::time::Duration;

const COLLECT_EVERY: Duration = Duration::from_secs(10);

/// Start the thread that has mimalloc purge, every few seconds, the freed pages
/// it queued for purging, whichever thread queued them.
pub fn spawn_collector() {
    let spawned = std::thread::Builder::new()
        .name("kroma-mi-collect".into())
        .spawn(|| loop {
            // SAFETY: mi_collect takes no pointer; it only purges pages that no
            // live allocation lies in.
            unsafe { libmimalloc_sys::mi_collect(true) };
            std::thread::sleep(COLLECT_EVERY);
        });
    let failed = |error: &std::io::Error| tracing::warn!(%error, "the allocator is not collected");
    let _ = spawned.inspect_err(failed);
}

/// What mimalloc holds committed from the system, now and at its peak, in bytes.
pub fn committed() -> (usize, usize) {
    let mut info = [0_usize; 8];
    let [elapsed, user, system, rss, peak_rss, commit, peak, faults] = &mut info;
    // SAFETY: mi_process_info writes only into the eight integers, which outlive the call.
    unsafe {
        libmimalloc_sys::mi_process_info(
            elapsed, user, system, rss, peak_rss, commit, peak, faults,
        );
    }
    (*commit, *peak)
}
