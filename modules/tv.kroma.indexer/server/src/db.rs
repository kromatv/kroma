//! The Indexers module's own persistence: the `indexers` table, registered via
//! `kroma::Module::migrations`. Secrets (`api_key`, per-indexer passwords in
//! `settings`) never leave this layer: the routes expose only a has-secret flag.

use anyhow::Result;
use rusqlite::{params, Connection, Row};

use kroma::db::{Migrations, Pool, Step};

const SCHEMA: Migrations = kroma::migrations!();

pub const MIGRATIONS: &str = SCHEMA.baseline;

/// Every change to this module's database since [`MIGRATIONS`], oldest first.
pub const STEPS: &[Step] = SCHEMA.steps;

/// A stored indexer row, credentials and all. This module's own, and it stays
/// here: what a consumer sees is [`crate::contract::IndexerRef`], which carries no
/// secret.
#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct IndexerRow {
    pub id: String,
    pub name: String,
    pub url: String,
    pub api_key: String,
    pub categories: Vec<u32>,
    pub enabled: bool,
    pub priority: i32,
    pub kind: String,
    pub definition_id: Option<String>,
    pub settings: String,
    pub last_ok_at: Option<i64>,
    pub last_error: Option<String>,
    pub created_at: i64,
}

const INDEXER_COLS: &str = "id, name, url, api_key, categories, enabled, priority, \
    kind, definition_id, settings, last_ok_at, last_error, created_at";

fn row_to_indexer(r: &Row) -> rusqlite::Result<IndexerRow> {
    let cats: String = r.get(4)?;
    Ok(IndexerRow {
        id: r.get(0)?,
        name: r.get(1)?,
        url: r.get(2)?,
        api_key: r.get(3)?,
        categories: cats
            .split(',')
            .filter_map(|c| c.trim().parse().ok())
            .collect(),
        enabled: r.get::<_, i64>(5)? != 0,
        priority: r.get(6)?,
        kind: r.get(7)?,
        definition_id: r.get(8)?,
        settings: r.get(9)?,
        last_ok_at: r.get(10)?,
        last_error: r.get(11)?,
        created_at: r.get(12)?,
    })
}

pub fn list_indexers(conn: &Connection) -> rusqlite::Result<Vec<IndexerRow>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {INDEXER_COLS} FROM indexers ORDER BY created_at"
    ))?;
    let rows = stmt.query_map([], row_to_indexer)?;
    rows.collect()
}

pub fn enabled_indexers(conn: &Connection) -> rusqlite::Result<Vec<IndexerRow>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {INDEXER_COLS} FROM indexers WHERE enabled = 1 ORDER BY priority DESC, created_at"
    ))?;
    let rows = stmt.query_map([], row_to_indexer)?;
    rows.collect()
}

pub fn get_indexer(conn: &Connection, id: &str) -> rusqlite::Result<Option<IndexerRow>> {
    let mut stmt = conn.prepare(&format!(
        "SELECT {INDEXER_COLS} FROM indexers WHERE id = ?1"
    ))?;
    let mut rows = stmt.query_map(params![id], row_to_indexer)?;
    rows.next().transpose()
}

/// [`get_indexer`] on a connection of its own from `pool`.
pub fn find_indexer(pool: &Pool, id: &str) -> Result<Option<IndexerRow>> {
    let conn = pool.get()?;
    Ok(get_indexer(&conn, id)?)
}

pub fn insert_indexer(pool: &Pool, row: &IndexerRow) -> Result<()> {
    let conn = pool.get()?;
    let cats = row
        .categories
        .iter()
        .map(u32::to_string)
        .collect::<Vec<_>>()
        .join(",");
    conn.execute(
        "INSERT INTO indexers \
            (id, name, url, api_key, categories, enabled, priority, kind, definition_id, settings, created_at) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11)",
        params![
            row.id, row.name, row.url, row.api_key, cats, row.enabled as i64, row.priority,
            row.kind, row.definition_id, row.settings, row.created_at
        ],
    )?;
    Ok(())
}

/// Partial update; `api_key = None` keeps the stored secret.
#[allow(clippy::too_many_arguments)]
pub fn update_indexer(
    pool: &Pool,
    id: &str,
    name: Option<&str>,
    url: Option<&str>,
    api_key: Option<&str>,
    categories: Option<&[u32]>,
    enabled: Option<bool>,
    priority: Option<i32>,
    settings: Option<&str>,
) -> Result<bool> {
    let conn = pool.get()?;
    let cats = categories.map(|c| c.iter().map(u32::to_string).collect::<Vec<_>>().join(","));
    let n = conn.execute(
        "UPDATE indexers SET \
            name = COALESCE(?2, name), \
            url = COALESCE(?3, url), \
            api_key = COALESCE(?4, api_key), \
            categories = COALESCE(?5, categories), \
            enabled = COALESCE(?6, enabled), \
            priority = COALESCE(?7, priority), \
            settings = COALESCE(?8, settings) \
         WHERE id = ?1",
        params![
            id,
            name,
            url,
            api_key,
            cats,
            enabled.map(|e| e as i64),
            priority,
            settings
        ],
    )?;
    Ok(n > 0)
}

pub fn delete_indexer(pool: &Pool, id: &str) -> Result<bool> {
    let conn = pool.get()?;
    Ok(conn.execute("DELETE FROM indexers WHERE id = ?1", params![id])? > 0)
}

pub fn note_indexer_result(
    pool: &Pool,
    id: &str,
    ok: bool,
    error: Option<&str>,
    now_ms: i64,
) -> Result<()> {
    let conn = pool.get()?;
    if ok {
        conn.execute(
            "UPDATE indexers SET last_ok_at = ?2, last_error = NULL WHERE id = ?1",
            params![id, now_ms],
        )?;
    } else {
        conn.execute(
            "UPDATE indexers SET last_error = ?2 WHERE id = ?1",
            params![id, error],
        )?;
    }
    Ok(())
}

#[cfg(test)]
mod tests;
