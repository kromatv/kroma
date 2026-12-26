use std::sync::{Mutex, OnceLock, PoisonError};
use std::time::{Duration, Instant};

use anyhow::Result;

const AGAIN_AFTER: Duration = Duration::from_secs(5);

/// A module's start: run until it succeeds once, and never after.
pub(crate) struct Start {
    done: OnceLock<()>,
    failed_at: Mutex<Option<Instant>>,
}

impl Start {
    pub(crate) const fn new() -> Self {
        Self {
            done: OnceLock::new(),
            failed_at: Mutex::new(None),
        }
    }

    pub(crate) fn is_done(&self) -> bool {
        self.done.get().is_some()
    }

    /// Runs `start` unless it already succeeded, and answers why it failed.
    pub(crate) fn for_a_call(&self, start: impl FnOnce() -> Result<()>) -> Result<(), String> {
        if self.is_done() {
            return Ok(());
        }
        self.recorded(start())
    }

    /// Runs `start` unless it already succeeded, or failed less than five
    /// seconds before `now`. Answers whether it still has to succeed.
    pub(crate) fn for_a_turn(&self, now: Instant, start: impl FnOnce() -> Result<()>) -> bool {
        if self.waits(now) {
            return true;
        }
        self.for_a_call(start).is_err()
    }

    fn waits(&self, now: Instant) -> bool {
        self.failed_at()
            .is_some_and(|at| now.duration_since(at) < AGAIN_AFTER)
    }

    fn recorded(&self, started: Result<()>) -> Result<(), String> {
        let failure = started.err().map(|error| format!("{error:#}"));
        let before = std::mem::replace(
            &mut *self.failed_at(),
            failure.as_ref().map(|_| Instant::now()),
        );
        let Some(reason) = failure else {
            let _ = self.done.set(());
            return Ok(());
        };
        if before.is_none() {
            tracing::error!(%reason, "the module did not start, and tries again");
        }
        Err(reason)
    }

    fn failed_at(&self) -> std::sync::MutexGuard<'_, Option<Instant>> {
        self.failed_at
            .lock()
            .unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests;
