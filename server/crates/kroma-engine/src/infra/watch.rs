//! Library watcher: a periodic re-scan, the reliable path for network mounts
//! (SMB/NFS deliver no change events for edits made on the NAS itself), plus a
//! best-effort `notify` watcher, both feeding one debounced worker thread.

use std::hash::{DefaultHasher, Hash, Hasher};
use std::sync::mpsc::{Receiver, RecvTimeoutError};
use std::time::Duration;

use tokio::runtime::Handle;
use tracing::info;

use crate::services::jobs::{Trigger, TriggerError};
use crate::services::scan::{self, ScanData};
use crate::state::SharedState;

use watched::Watched;

mod watched;

const DEFAULT_INTERVAL_SECS: u64 = 300;
const DEBOUNCE: Duration = Duration::from_secs(2);

/// `baseline` is the startup scan's signature: nothing is re-emitted until the
/// file set changes.
pub fn spawn(state: SharedState, baseline: u64) {
    // Captured on the tokio thread: the watcher's std::thread has no runtime.
    let handle = Handle::current();

    std::thread::spawn(move || {
        let folders = crate::services::settings::all_folders(&state.settings, &state.config);
        let mut watched = Watched::start(folders);
        info!(fs_events = watched.fs_events(), "library watcher started");

        watch_loop(&state, &handle, &mut watched, baseline);
    });
}

fn watch_loop(state: &SharedState, handle: &Handle, watched: &mut Watched, baseline: u64) {
    let _runtime = handle.enter();
    let mut last = baseline;
    // The interval is read again each time, so an admin's change needs no restart.
    while woken(&watched.rx, watch_interval(state)) {
        watched.refresh();
        while watched.rx.recv_timeout(DEBOUNCE).is_ok() {}
        trigger_if_changed(state, &mut last);
    }
}

// Waits for a file event, or for `interval` to pass unless it is zero. `false`
// once nothing can send an event any more.
fn woken(events: &Receiver<()>, interval: Duration) -> bool {
    if interval.is_zero() {
        return events.recv().is_ok();
    }
    events.recv_timeout(interval) != Err(RecvTimeoutError::Disconnected)
}

// Zero turns the periodic tick off; a file event still wakes the loop.
fn watch_interval(state: &SharedState) -> Duration {
    let set = u64::try_from(state.settings.get_i64("watchIntervalSecs"));
    let named = || std::env::var("KROMA_WATCH_INTERVAL").ok()?.trim().parse().ok();
    Duration::from_secs(set.ok().or_else(named).unwrap_or(DEFAULT_INTERVAL_SECS))
}

fn trigger_if_changed(state: &SharedState, last: &mut u64) {
    if !state.settings.get_bool("watchAutoScan") {
        return;
    }
    let Ok(defs) = crate::services::settings::library_defs(&state.settings, &state.config) else {
        return;
    };
    let now = signature(&scan::scan_all(&defs));
    if now == *last {
        return;
    }
    info!("watcher: filesystem change detected triggering library-change jobs");
    let asked = state.jobs.jobs_for_trigger(Trigger::LibraryChange);
    let asked = asked.into_iter().map(|id| state.jobs.trigger(state.clone(), id, "watch"));
    if is_taken(&asked.collect::<Vec<_>>()) {
        *last = now;
    }
}

// A scan already running may have read the folder before the change, so the
// change waits for the next tick.
fn is_taken(asked: &[Result<String, TriggerError>]) -> bool {
    asked.iter().any(Result::is_ok) || !asked.contains(&Err(TriggerError::AlreadyRunning))
}

/// A digest of every file's path, size and mtime, and of every picture and
/// `.nfo` file kept beside a title, in no particular order: a file added,
/// removed, moved, renamed, resized or touched changes it, and so does a
/// poster, a backdrop or an `.nfo` put beside a title, edited or taken away.
pub fn signature(data: &ScanData) -> u64 {
    let files = data.items.iter().flat_map(|item| &item.files);
    let files = files.map(|f| hashed(&(&f.id, f.size, data.mtimes.get(&f.id).copied().flatten())));
    let pictures = data.art_beside.iter().map(|p| hashed(&(&p.subject_id, p.role, &p.url)));
    let nfos = data.nfo_beside.iter().map(|n| hashed(&(&n.subject_id, &n.path, n.modified)));
    files.chain(pictures).chain(nfos).fold(0u64, u64::wrapping_add)
}

fn hashed(value: &impl Hash) -> u64 {
    let mut h = DefaultHasher::new();
    value.hash(&mut h);
    h.finish()
}

#[cfg(test)]
mod tests;
