//! The [`JobContext`] handed to a running job: logging, progress reporting
//! and cooperative cancellation.

use std::sync::atomic::Ordering;
use std::sync::Arc;

use crate::db;
use crate::infra::events::ServerEvent;
use crate::state::SharedState;

use super::{now_ms, RunHandle};

#[cfg(test)]
mod tests;

/// The handle a job body uses to talk to the system. Cheap to pass by reference.
pub struct JobContext {
    pub state: SharedState,
    handle: Arc<RunHandle>,
}

impl JobContext {
    pub(super) fn new(state: SharedState, handle: Arc<RunHandle>) -> Self {
        Self { state, handle }
    }

    #[cfg(test)]
    pub(crate) fn from_handle(state: SharedState, handle: Arc<RunHandle>) -> Self {
        Self { state, handle }
    }

    #[cfg(test)]
    pub(crate) fn for_test(state: SharedState) -> Self {
        Self::from_handle(
            state,
            Arc::new(RunHandle::new("test-run".into(), "test.job".into())),
        )
    }

    #[cfg(test)]
    pub(crate) fn cancelled_for_test(state: SharedState) -> Self {
        let ctx = Self::for_test(state);
        ctx.handle.request_cancel();
        ctx
    }

    pub fn run_id(&self) -> &str {
        &self.handle.run_id
    }

    /// Long jobs should poll this between units of work and return early;
    /// returning `Ok(())` records the run as `cancelled`.
    pub fn cancelled(&self) -> bool {
        self.handle.is_cancelled()
    }

    /// `total == 0` renders as an indeterminate bar. The WS broadcast and the
    /// DB write are each throttled to ~1/s, the write shared with the run's log
    /// lines; the in-memory value updates on every call.
    pub fn progress(&self, done: usize, total: usize) {
        let (d, t) = (done as i64, total as i64);
        self.handle.done.store(d, Ordering::Relaxed);
        self.handle.total.store(t, Ordering::Relaxed);
        self.handle.journal.note_progress(d, t);
        let now = now_ms();
        self.handle
            .journal
            .write_due(&self.state.db, &self.handle.run_id, now);
        let last = self.handle.last_flush_ms.load(Ordering::Relaxed);
        let terminal = total > 0 && done >= total;
        if !terminal && now - last < 1000 {
            return;
        }
        self.handle.last_flush_ms.store(now, Ordering::Relaxed);
        self.state.events.publish(ServerEvent::JobProgress {
            key: self.handle.key.clone(),
            run_id: self.handle.run_id.clone(),
            done,
            total,
        });
    }

    /// Append a log line (streamed over the WS bus at once, mirrored to
    /// tracing, and persisted in batches of about a second). `level` is
    /// `"debug" | "info" | "warn" | "error"`; all of them persist, so the admin
    /// run view shows the full story and not just `info`.
    pub fn log(&self, level: &'static str, message: impl Into<String>) {
        self.handle.log(&self.state, level, message.into());
    }

    pub fn debug(&self, message: impl Into<String>) {
        self.log("debug", message);
    }

    /// An owned `debug`-level logger for helpers that outlive a borrow of
    /// `self`; it writes to this same run, exactly like [`debug`](Self::debug).
    pub fn debug_logger(&self) -> Box<dyn Fn(String) + Send + Sync> {
        let state = self.state.clone();
        let handle = self.handle.clone();
        Box::new(move |message: String| handle.log(&state, "debug", message))
    }

    pub fn info(&self, message: impl Into<String>) {
        self.log("info", message);
    }

    pub fn warn(&self, message: impl Into<String>) {
        self.log("warn", message);
    }

    /// A failure within a run that can still complete.
    pub fn error(&self, message: impl Into<String>) {
        self.log("error", message);
    }
}

impl Drop for JobContext {
    fn drop(&mut self) {
        let (pool, run_id) = (&self.state.db, &self.handle.run_id);
        self.handle
            .journal
            .close(|rest| rest.is_empty() || db::write_run_journal(pool, run_id, &rest).is_ok());
    }
}
