//! Resume positions answered from memory. A save waits here, the latest one per
//! account and item, until one background writer puts everything pending into
//! the database in one transaction.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use kroma_domain::{ProgressEntry, WatchThresholds};
use tokio::sync::Notify;

use crate::db::{self, ItemMarks, Pool, PositionSave};
use crate::infra::or_warn::OrWarn as _;

mod marks;
mod queue;
#[cfg(test)]
mod tests;

use marks::MarksCache;
use queue::{Queue, key};

const FIRST_RETRY: Duration = Duration::from_secs(1);
const LAST_RETRY: Duration = Duration::from_secs(60);

/// A position a player reports for one account and item.
#[derive(Debug, Clone)]
pub struct Reported {
    pub user_id: String,
    pub item_id: String,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
}

/// The resume positions saved and not yet written, the one writer that drains
/// them, and what the watched rule reads about each item.
pub struct ProgressWriter {
    db: Pool,
    queue: Mutex<Queue>,
    draining: Mutex<()>,
    arrived: Notify,
    marks: MarksCache,
}

impl ProgressWriter {
    /// A writer over `db` with nothing pending. Nothing is written in the
    /// background until [`Self::spawn_writer`].
    pub fn new(db: Pool) -> Self {
        Self {
            db,
            queue: Mutex::default(),
            draining: Mutex::default(),
            arrived: Notify::new(),
            marks: MarksCache::default(),
        }
    }

    /// The marks remembered for `item_id`, while they are fresh.
    pub fn cached_marks(&self, item_id: &str) -> Option<ItemMarks> {
        self.marks.get(item_id, Instant::now())
    }

    /// Remembers `marks` for `item_id` for a few minutes.
    pub fn remember_marks(&self, item_id: &str, marks: ItemMarks) {
        self.marks.put(item_id, marks, Instant::now());
    }

    /// Queues `reported`, stamped now, in place of any older save of the same
    /// account and item, wakes the writer, and says whether it finishes the
    /// item: past the credits in `marks`, or past `played_percent` of the
    /// runtime the player reported, else of the one in `marks`.
    pub fn save(&self, reported: Reported, marks: ItemMarks, played_percent: i64) -> bool {
        let runtime = reported.duration_ms.filter(|d| *d > 0).or(marks.runtime_ms);
        let position_ms = reported.position_ms;
        let finished =
            kroma_domain::finished(position_ms, runtime, marks.credits_ms, played_percent);
        lock(&self.queue).wait(PositionSave {
            user_id: reported.user_id,
            item_id: reported.item_id,
            position_ms,
            duration_ms: reported.duration_ms,
            updated_at: kroma_primitives::now_iso8601(),
            finished,
        });
        self.arrived.notify_one();
        finished
    }

    /// One item's resume position for an account, judged against `thresholds`:
    /// its pending save when there is one, else the one stored.
    pub fn read(
        &self,
        (user_id, item_id): (&str, &str),
        thresholds: WatchThresholds,
    ) -> anyhow::Result<Option<ProgressEntry>> {
        let pending = lock(&self.queue).latest(&key(user_id, item_id)).cloned();
        match pending {
            Some(save) => db::judge_save(&self.db, &save, thresholds).map(Some),
            None => db::get_progress(&self.db, (user_id, item_id), thresholds),
        }
    }

    /// Runs `write` once every pending save is written and no drain is in
    /// flight: a write that changes an item, or a whole show, lands after every
    /// save made before it, and nothing pending undoes it.
    pub fn after_pending<T>(&self, write: impl FnOnce() -> anyhow::Result<T>) -> anyhow::Result<T> {
        let _draining = lock(&self.draining);
        self.write_taken(Queue::take_all)?;
        write()
    }

    /// Writes every pending save now, once any drain in flight is done. On
    /// failure the saves stay pending, behind any newer save of the same item.
    pub fn flush(&self) -> anyhow::Result<()> {
        let _draining = lock(&self.draining);
        self.write_taken(Queue::take_all)
    }

    fn write_taken(
        &self,
        take: impl FnOnce(&mut Queue) -> Vec<PositionSave>,
    ) -> anyhow::Result<()> {
        let saves = take(&mut lock(&self.queue));
        if saves.is_empty() {
            return Ok(());
        }
        let written = db::write_saves(&self.db, &saves);
        let mut queue = lock(&self.queue);
        if written.is_ok() {
            queue.written();
        } else {
            queue.refused();
        }
        written
    }

    /// Writes the pending saves in the background as they arrive, for the life
    /// of the process. A drain that fails is tried again after a pause that
    /// doubles up to a minute.
    pub fn spawn_writer(self: Arc<Self>) {
        tokio::spawn(async move {
            loop {
                self.next_drain().await;
            }
        });
    }

    async fn next_drain(self: &Arc<Self>) {
        self.arrived.notified().await;
        let mut pause = FIRST_RETRY;
        while !self.drain().await {
            tokio::time::sleep(pause).await;
            pause = (pause * 2).min(LAST_RETRY);
        }
    }

    async fn drain(self: &Arc<Self>) -> bool {
        let writer = Arc::clone(self);
        let written = tokio::task::spawn_blocking(move || writer.flush()).await;
        let written = written.map_err(anyhow::Error::from).flatten();
        written
            .or_warn("the resume positions could not be written yet")
            .is_some()
    }
}

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}
