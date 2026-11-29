use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};

use super::JobKey;

const PRUNE_EVERY_MS: i64 = 60 * 60 * 1_000;

#[cfg(test)]
mod tests;

#[derive(Clone, Copy, Default)]
struct Seen {
    last_failed: Option<bool>,
    pruned_ms: Option<i64>,
}

#[derive(Default)]
pub(super) struct SinceBoot(Mutex<HashMap<JobKey, Seen>>);

impl SinceBoot {
    pub(super) fn may_be_failing(&self, job: JobKey) -> bool {
        self.seen(job).last_failed != Some(false)
    }

    pub(super) fn failed(&self, job: JobKey) {
        self.entries().entry(job).or_default().last_failed = Some(true);
    }

    pub(super) fn succeeded(&self, job: JobKey) {
        self.entries().entry(job).or_default().last_failed = Some(false);
    }

    pub(super) fn prune_due(&self, job: JobKey, now_ms: i64) -> bool {
        self.seen(job)
            .pruned_ms
            .is_none_or(|at| now_ms - at >= PRUNE_EVERY_MS)
    }

    pub(super) fn pruned(&self, job: JobKey, now_ms: i64) {
        self.entries().entry(job).or_default().pruned_ms = Some(now_ms);
    }

    fn seen(&self, job: JobKey) -> Seen {
        self.entries().get(&job).copied().unwrap_or_default()
    }

    fn entries(&self) -> MutexGuard<'_, HashMap<JobKey, Seen>> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
