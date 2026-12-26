use std::collections::VecDeque;
use std::sync::{Mutex, MutexGuard, PoisonError};

use tracing::warn;

use crate::db;
use crate::model::JobLog;

const WRITE_EVERY_MS: i64 = 1_000;

pub(super) const LINES_SHOWN: usize = 500;

#[cfg(test)]
mod tests;

#[derive(Default)]
struct Batch {
    logs: Vec<JobLog>,
    progress: Option<(i64, i64)>,
}

impl Batch {
    fn journal(&self) -> db::RunJournal<'_> {
        db::RunJournal {
            progress: self.progress,
            logs: &self.logs,
        }
    }
}

#[derive(Default)]
struct Pending {
    unwritten: Batch,
    recent: VecDeque<JobLog>,
    written_ms: i64,
    closed: bool,
}

impl Pending {
    fn is_due(&self, now_ms: i64) -> bool {
        let waited = self.closed || now_ms - self.written_ms >= WRITE_EVERY_MS;
        waited && !self.unwritten.journal().is_empty()
    }
}

pub(super) struct Journal {
    pending: Mutex<Pending>,
    writing: Mutex<()>,
}

impl Journal {
    pub(super) fn new(now_ms: i64) -> Self {
        let pending = Pending {
            written_ms: now_ms,
            ..Pending::default()
        };
        Self {
            pending: Mutex::new(pending),
            writing: Mutex::new(()),
        }
    }

    pub(super) fn record(&self, line: JobLog) {
        let mut pending = lock(&self.pending);
        if pending.recent.len() == LINES_SHOWN {
            pending.recent.pop_front();
        }
        pending.recent.push_back(line.clone());
        pending.unwritten.logs.push(line);
    }

    pub(super) fn note_progress(&self, done: i64, total: i64) {
        lock(&self.pending).unwritten.progress = Some((done, total));
    }

    pub(super) fn recent(&self) -> Vec<JobLog> {
        lock(&self.pending).recent.iter().cloned().collect()
    }

    pub(super) fn write_due(&self, pool: &db::Pool, run_id: &str, now_ms: i64) {
        let Some(_writing) = self.writer_when_due(now_ms) else {
            return;
        };
        let batch = self.take(now_ms);
        if batch.journal().is_empty() {
            return;
        }
        if let Err(e) = db::write_run_journal(pool, run_id, &batch.journal()) {
            warn!(run = %run_id, error = %e, "failed to write job logs; kept for the next write");
            self.restore(batch);
        }
    }

    pub(super) fn close(&self, write: impl FnOnce(db::RunJournal<'_>) -> bool) -> bool {
        let _writing = lock(&self.writing);
        let batch = {
            let mut pending = lock(&self.pending);
            pending.closed = true;
            std::mem::take(&mut pending.unwritten)
        };
        write(batch.journal())
    }

    fn writer_when_due(&self, now_ms: i64) -> Option<MutexGuard<'_, ()>> {
        let closed = {
            let pending = lock(&self.pending);
            if !pending.is_due(now_ms) {
                return None;
            }
            pending.closed
        };
        if closed {
            return Some(lock(&self.writing));
        }
        self.writing.try_lock().ok()
    }

    fn take(&self, now_ms: i64) -> Batch {
        let mut pending = lock(&self.pending);
        pending.written_ms = now_ms;
        std::mem::take(&mut pending.unwritten)
    }

    fn restore(&self, batch: Batch) {
        let mut pending = lock(&self.pending);
        pending.unwritten.logs.splice(0..0, batch.logs);
        pending.unwritten.progress = pending.unwritten.progress.or(batch.progress);
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
