use std::collections::HashMap;
use std::path::PathBuf;

use kroma::db::PooledConn;
use kroma::prelude::*;
use kroma::primitives::now_ms;
use serde_json::json;

use super::Removal;
use crate::space::Space;
use crate::titles::Title;

/// Where a removal stands. `Stayed` is a title that no longer matched when its
/// turn came.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq, Serialize, Deserialize, kroma::Wire)]
#[serde(rename_all = "camelCase")]
pub enum State {
    #[default]
    Queued,
    Removing,
    Removed,
    Stayed,
    Failed,
    Returning,
    Back,
}

impl State {
    fn stored(self) -> &'static str {
        match self {
            State::Queued => "queued",
            State::Removing => "removing",
            State::Removed => "removed",
            State::Stayed => "stayed",
            State::Failed => "failed",
            State::Returning => "returning",
            State::Back => "back",
        }
    }
}

/// One row of the ledger.
#[derive(Debug, Clone, Deserialize)]
pub struct Entry {
    pub id: i64,
    #[serde(deserialize_with = "from_json")]
    pub title: Title,
    pub days: i64,
    pub size: i64,
    pub confirmed_by: String,
    pub asked_at: i64,
    pub settled_at: Option<i64>,
    pub state: State,
    pub reason: Option<String>,
}

fn from_json<'de, D: serde::Deserializer<'de>>(cell: D) -> Result<Title, D::Error> {
    serde_json::from_str(&String::deserialize(cell)?).map_err(serde::de::Error::custom)
}

impl From<Entry> for Removal {
    fn from(entry: Entry) -> Self {
        Removal {
            id: entry.id,
            title: entry.title,
            days: entry.days,
            size: entry.size,
            confirmed_by: entry.confirmed_by,
            asked_at: entry.asked_at,
            settled_at: entry.settled_at,
            state: entry.state,
            reason: entry.reason,
            leaves_at: None,
            left_in: None,
        }
    }
}

/// What an admin confirmed.
pub struct Asked {
    pub title: Title,
    pub days: i64,
    pub confirmed_by: String,
    pub asked_at: i64,
}

/// A file that waits in the bin, and where it was.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
pub struct Waiting {
    pub removal: i64,
    pub home: PathBuf,
    pub bin: PathBuf,
}

const COLUMNS: &str = "id, title, days, size, confirmed_by, asked_at, settled_at, state, reason";

/// Queues what was confirmed, unless it is on its way already, and answers the
/// removals queued.
pub async fn ask(ctx: &Ctx, asked: Vec<Asked>) -> Result<Vec<i64>> {
    ctx.store().run(move |conn| queue(conn, &asked)).await
}

fn queue(conn: &mut PooledConn, asked: &[Asked]) -> Result<Vec<i64>> {
    let tx = conn.transaction()?;
    let mut queued = Vec::new();
    for one in asked {
        let added = tx.execute(
            "INSERT INTO removals (item, title, days, confirmed_by, asked_at) \
             SELECT ?1, ?2, ?3, ?4, ?5 \
              WHERE NOT EXISTS (SELECT 1 FROM removals \
                                 WHERE item = ?1 AND state IN ('queued', 'removing', 'returning'))",
            (
                &one.title.item,
                json!(one.title).to_string(),
                one.days,
                &one.confirmed_by,
                one.asked_at,
            ),
        )?;
        if added > 0 {
            queued.push(tx.last_insert_rowid());
        }
    }
    tx.commit()?;
    Ok(queued)
}

/// Queues the return of a removed title, and answers whether it was one.
pub async fn ask_back(ctx: &Ctx, id: i64) -> Result<usize> {
    let sql = "UPDATE removals SET state = 'returning', reason = NULL \
               WHERE id = ?1 AND state = 'removed'";
    ctx.store().execute(sql, (id,)).await
}

/// The items whose removal is still being done.
pub async fn on_their_way(ctx: &Ctx) -> Result<Vec<String>> {
    let sql = "SELECT item FROM removals WHERE state IN ('queued', 'removing', 'returning')";
    ctx.store().all(sql, ()).await
}

pub async fn latest(ctx: &Ctx, most: i64) -> Result<Vec<Entry>> {
    let sql = format!("SELECT {COLUMNS} FROM removals ORDER BY id DESC LIMIT ?1");
    ctx.store().all(&sql, (most,)).await
}

pub async fn in_state(ctx: &Ctx, state: State) -> Result<Vec<Entry>> {
    let sql = format!("SELECT {COLUMNS} FROM removals WHERE state = ?1 ORDER BY id");
    ctx.store().all(&sql, (state.stored(),)).await
}

/// The oldest removal or return still to do.
pub async fn next(ctx: &Ctx) -> Result<Option<Entry>> {
    let sql = format!(
        "SELECT {COLUMNS} FROM removals WHERE state IN ('queued', 'returning') ORDER BY id LIMIT 1"
    );
    ctx.store().optional(&sql, ()).await
}

/// Records that `id` is being removed, and what puts it back.
pub async fn begin(ctx: &Ctx, id: i64, (space, monitoring): (Space, Option<String>)) -> Result<()> {
    let sql = "UPDATE removals SET state = 'removing', size = ?2, monitoring = ?3 WHERE id = ?1";
    ctx.store()
        .execute(sql, (id, space.size, monitoring))
        .await?;
    Ok(())
}

pub async fn settle(ctx: &Ctx, id: i64, (state, reason): (State, Option<&str>)) -> Result<()> {
    let sql = "UPDATE removals SET state = ?2, reason = ?3, settled_at = ?4 WHERE id = ?1";
    let row = (id, state.stored(), reason.map(str::to_string), now_ms());
    ctx.store().execute(sql, row).await?;
    Ok(())
}

pub async fn note_moved(ctx: &Ctx, moved: &Waiting) -> Result<()> {
    let text = |path: &PathBuf| path.to_string_lossy().into_owned();
    let row = (moved.removal, text(&moved.home), text(&moved.bin));
    ctx.store()
        .execute(
            "INSERT OR REPLACE INTO removed_files (removal, home, bin) VALUES (?1, ?2, ?3)",
            row,
        )
        .await?;
    Ok(())
}

pub async fn files_of(ctx: &Ctx, id: i64) -> Result<Vec<Waiting>> {
    let sql = "SELECT removal, home, bin FROM removed_files WHERE removal = ?1 ORDER BY home";
    ctx.store().all(sql, (id,)).await
}

pub async fn files_waiting(ctx: &Ctx) -> Result<HashMap<i64, Vec<Waiting>>> {
    let sql = "SELECT f.removal, f.home, f.bin FROM removed_files f \
               JOIN removals r ON r.id = f.removal WHERE r.state = 'removed'";
    let files: Vec<Waiting> = ctx.store().all(sql, ()).await?;
    let mut by_removal: HashMap<i64, Vec<Waiting>> = HashMap::new();
    for file in files {
        by_removal.entry(file.removal).or_default().push(file);
    }
    Ok(by_removal)
}

/// What monitoring held of a removed title.
pub async fn monitoring_of(ctx: &Ctx, id: i64) -> Result<Option<String>> {
    let sql = "SELECT monitoring FROM removals WHERE id = ?1";
    let stored: Option<Option<String>> = ctx.store().optional(sql, (id,)).await?;
    Ok(stored.flatten())
}

/// A title that could not go back is removed still, since the day it was.
pub async fn reopen(ctx: &Ctx, id: i64, reason: &'static str) -> Result<()> {
    let sql = "UPDATE removals SET state = 'removed', reason = ?2 WHERE id = ?1";
    ctx.store().execute(sql, (id, reason)).await?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_state_is_stored_under_the_name_it_is_read_back_from() {
        for state in [
            State::Queued,
            State::Removing,
            State::Removed,
            State::Stayed,
            State::Failed,
            State::Returning,
            State::Back,
        ] {
            assert_eq!(json!(state), state.stored());
        }
    }
}
