use std::sync::atomic::{AtomicBool, AtomicI64, Ordering};

use crate::infra::events::ServerEvent;
use crate::model::JobLog;
use crate::state::SharedState;

use super::journal::Journal;
use super::now_ms;

/// Live state of an in-flight run, kept in the manager's `running` map so the
/// admin API can report progress and request cancellation without touching the
/// DB. Atomics so the job thread and HTTP handlers don't contend on a lock.
pub struct RunHandle {
    pub run_id: String,
    pub key: String,
    pub(super) cancel: AtomicBool,
    pub(super) interrupted: AtomicBool,
    pub(super) done: AtomicI64,
    pub(super) total: AtomicI64,
    pub(super) last_flush_ms: AtomicI64,
    pub(super) journal: Journal,
}

impl RunHandle {
    pub fn new(run_id: String, key: String) -> Self {
        Self {
            run_id,
            key,
            cancel: AtomicBool::default(),
            interrupted: AtomicBool::default(),
            done: AtomicI64::default(),
            total: AtomicI64::default(),
            last_flush_ms: AtomicI64::default(),
            journal: Journal::new(now_ms()),
        }
    }

    /// Cancellation is cooperative: the job observes it via
    /// [`JobContext::cancelled`](super::JobContext::cancelled).
    pub fn request_cancel(&self) {
        self.cancel.store(true, Ordering::Relaxed);
    }

    pub fn is_cancelled(&self) -> bool {
        self.cancel.load(Ordering::Relaxed)
    }

    pub(super) fn interrupt(&self) {
        self.interrupted.store(true, Ordering::Relaxed);
        self.request_cancel();
    }

    pub(super) fn is_interrupted(&self) -> bool {
        self.interrupted.load(Ordering::Relaxed)
    }

    /// `total == 0` means "indeterminate".
    pub fn progress(&self) -> (i64, i64) {
        let done = self.done.load(Ordering::Relaxed);
        (done, self.total.load(Ordering::Relaxed))
    }

    pub(super) fn log(&self, state: &SharedState, level: &'static str, message: String) {
        self.mirror(level, &message);
        self.append(state, level, message);
        self.journal.write_due(&state.db, &self.run_id, now_ms());
    }

    pub(super) fn append(&self, state: &SharedState, level: &'static str, message: String) {
        self.journal.record(JobLog {
            ts: now_ms(),
            level: level.to_string(),
            message: message.clone(),
        });
        state.events.publish(ServerEvent::JobLog {
            run_id: self.run_id.clone(),
            level,
            message,
        });
    }

    fn mirror(&self, level: &str, message: &str) {
        match level {
            "error" => tracing::error!(job = %self.key, run = %self.run_id, "{message}"),
            "warn" => tracing::warn!(job = %self.key, run = %self.run_id, "{message}"),
            "debug" => tracing::debug!(job = %self.key, run = %self.run_id, "{message}"),
            _ => tracing::info!(job = %self.key, run = %self.run_id, "{message}"),
        }
    }
}
