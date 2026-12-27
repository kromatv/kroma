//! Opening a database: the pool with the pragmas applied, and a module's own
//! migrations on top of it.

use std::path::Path;
#[cfg(not(target_family = "wasm"))]
use std::sync::Weak;
use std::sync::{Arc, Mutex};

use anyhow::{Context, Result};
use rusqlite::Connection;

use crate::{Change, Legacy, Migrated, Pool, PoolInner, Schema, SqlStep, Step};

const STORE_BASELINE: u32 = 1;

/// A pool over `path` with the pragmas applied and NO schema.
///
/// For a database this crate does not own the shape of -- a module's own file,
/// whose tables come from that module's `migrations()`. [`init`] would stamp the
/// whole core schema into it, which is forty tables it will never read.
pub fn open(path: &Path) -> Result<Pool> {
    pool_at(path, 4)
}

/// A pool over `path` keeping up to `max_idle` connections warm, for a database
/// whose owner applies its own schema afterwards.
pub fn open_with(path: &Path, max_idle: usize) -> Result<Pool> {
    pool_at(path, max_idle)
}

#[cfg(target_family = "wasm")]
pub(crate) fn pool_at(path: &Path, max_idle: usize) -> Result<Pool> {
    let pool = Arc::new(PoolInner {
        path: path.to_path_buf(),
        idle: Mutex::new(Vec::new()),
        max_idle,
        watches: Arc::default(),
    });
    let _ = pool.get()?;
    Ok(pool)
}

#[cfg(not(target_family = "wasm"))]
pub(crate) fn pool_at(path: &Path, max_idle: usize) -> Result<Pool> {
    scoped_pool_at(path, max_idle, None)
}

/// The one place a [`Pool`] is built. `scope` is `None` for a database its owner
/// is not scoped against, and the module grant otherwise.
///
/// Opens one connection before returning, so a path that cannot be opened fails
/// here rather than at whatever query happens to run first.
#[cfg(not(target_family = "wasm"))]
pub(crate) fn scoped_pool_at(
    path: &Path,
    max_idle: usize,
    scope: Option<crate::authorizer::Scope>,
) -> Result<Pool> {
    let _ = path.parent().map(std::fs::create_dir_all);
    let pool = Arc::new_cyclic(|itself| PoolInner {
        path: path.to_path_buf(),
        idle: Mutex::new(Vec::new()),
        max_idle,
        watches: Arc::default(),
        scope,
        log: crate::pool::checkpoint::Log::default(),
        itself: Weak::clone(itself),
    });
    let _ = pool.get()?;
    crate::private::keep_private(path);
    Ok(pool)
}

/// Apply a module's own schema, the SQL its `migrations()` returns. `IF NOT
/// EXISTS` DDL, so it is idempotent across every boot; one batch, so a syntax
/// error surfaces instead of being silently swallowed.
pub fn apply_migrations(conn: &Connection, sql: &str) -> Result<()> {
    conn.execute_batch(sql)
        .context("failed to apply module schema")
}

/// Brings a module's own database to its last step. `baseline` is the module's
/// `migrations()`: a new file is created from it, and a file from before the
/// module had steps runs it once more (it is `IF NOT EXISTS` DDL) before taking
/// them.
pub fn migrate_store(store: &Pool, name: &str, baseline: &str, steps: &[Step]) -> Result<Migrated> {
    migrate_own(store, name, baseline, steps)
}

/// [`migrate_store`] for a schema read at run time, the way the host applies a
/// module's.
pub fn migrate_store_sql(store: &Pool, name: &str, baseline: &str, steps: &[SqlStep]) -> Result<Migrated> {
    migrate_own(store, name, baseline, steps)
}

/// The schema version [`migrate_store`] brings a database to with `steps` steps.
pub fn store_version(steps: usize) -> u32 {
    STORE_BASELINE + steps as u32
}

fn migrate_own<C: Change>(store: &Pool, name: &str, baseline: &str, steps: &[C]) -> Result<Migrated> {
    let schema = Schema {
        name,
        baseline,
        baseline_version: STORE_BASELINE,
        steps,
        legacy: Some(Legacy::Sql(baseline)),
        readable_from: None,
    };
    let mut conn = store.get()?;
    crate::migrate(&mut conn, &schema, Some(store.path()))
}

#[cfg(test)]
mod tests;
