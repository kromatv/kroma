use std::sync::atomic::Ordering;
use std::time::{SystemTime, UNIX_EPOCH};

use kroma_db::Pool;
use kroma_engine::services::subtitles::TranscribeJob;
use rusqlite::Connection;

/// The row a running transcription writes its progress in and reads its cancel
/// flag from. It is best effort: a database that cannot be reached skips a
/// look, and never fails the job. The row goes when this is dropped.
pub(super) struct ProgressRow<'a> {
    pool: &'a Pool,
    id: String,
    stage: String,
}

struct Seen {
    stage: String,
    done: i64,
    total: i64,
}

impl<'a> ProgressRow<'a> {
    pub(super) fn open(pool: &'a Pool, track: u32) -> Self {
        let since_epoch = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .unwrap_or_default();
        let row = Self {
            pool,
            id: format!("wj-{}-{track}", since_epoch.as_nanos()),
            stage: String::new(),
        };
        row.write("INSERT OR REPLACE INTO whisper_jobs (id, stage, done, total, cancel) VALUES (?1,'',0,0,0)");
        row
    }

    pub(super) fn id(&self) -> &str {
        &self.id
    }

    /// Passes a cancelled job on to the module, and what the module wrote since
    /// the last look back to the job.
    pub(super) fn follow(&mut self, job: &TranscribeJob<'_>) {
        if job.cancel.load(Ordering::Relaxed) {
            self.write("UPDATE whisper_jobs SET cancel = 1 WHERE id = ?1");
        }
        let Some(seen) = self.seen() else { return };
        if !seen.stage.is_empty() && seen.stage != self.stage {
            (job.on_stage)(&seen.stage);
            self.stage = seen.stage;
        }
        if seen.total > 0 {
            (job.on_progress)(seen.done as usize, seen.total as usize);
        }
    }

    fn write(&self, sql: &str) {
        if let Ok(conn) = self.pool.get() {
            let _ = conn.execute(sql, [&self.id]);
        }
    }

    fn seen(&self) -> Option<Seen> {
        let conn = self.pool.get().ok()?;
        read(&conn, &self.id).ok()
    }
}

impl Drop for ProgressRow<'_> {
    fn drop(&mut self) {
        self.write("DELETE FROM whisper_jobs WHERE id = ?1");
    }
}

fn read(conn: &Connection, id: &str) -> rusqlite::Result<Seen> {
    let sql = "SELECT stage, done, total FROM whisper_jobs WHERE id = ?1";
    conn.query_row(sql, [id], |row| {
        Ok(Seen {
            stage: row.get(0)?,
            done: row.get(1)?,
            total: row.get(2)?,
        })
    })
}
