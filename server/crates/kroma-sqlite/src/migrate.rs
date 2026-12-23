//! Versioned migrations keyed on `PRAGMA user_version`: a fresh file starts from
//! a baseline, every later change is a numbered step, and an up-to-date database
//! costs one read of its header.

use std::cmp::Ordering;
use std::path::Path;

use anyhow::{bail, Context, Result};
use rusqlite::Connection;

pub(crate) mod snapshots;

/// What a [`Step`] runs, inside the transaction that also records its version.
pub enum Run {
    Sql(&'static str),
    Code(fn(&Connection) -> rusqlite::Result<()>),
}

/// One change to a schema, applied once and never edited after it ships.
pub struct Step {
    pub name: &'static str,
    pub run: Run,
    /// Turns foreign keys off around the step and checks them before it
    /// commits: SQLite ignores the pragma inside a transaction, and rebuilding a
    /// table drops it while other tables still point at it. Rows that pointed
    /// at nothing before the step do not count against it.
    pub rebuilds: bool,
}

/// A module's schema as its `migrations/` folder holds it, which
/// `kroma_module_sdk::migrations!()` reads at compile time: the first file
/// creates a new database, and every later file is a [`Step`].
pub struct Migrations {
    pub baseline: &'static str,
    pub steps: &'static [Step],
}

/// A [`Step`] that is SQL read at run time rather than compiled in, the way the
/// host reads a module's.
pub struct SqlStep<'a> {
    pub name: &'a str,
    pub sql: &'a str,
    pub rebuilds: bool,
}

/// What [`migrate`] applies as one numbered change: a [`Step`] or an [`SqlStep`].
pub trait Change {
    fn name(&self) -> &str;
    fn rebuilds(&self) -> bool;
    fn apply(&self, conn: &Connection) -> Result<()>;
}

impl Change for Step {
    fn name(&self) -> &str {
        self.name
    }

    fn rebuilds(&self) -> bool {
        self.rebuilds
    }

    fn apply(&self, conn: &Connection) -> Result<()> {
        match self.run {
            Run::Sql(sql) => conn.execute_batch(sql)?,
            Run::Code(code) => code(conn)?,
        }
        Ok(())
    }
}

impl Change for SqlStep<'_> {
    fn name(&self) -> &str {
        self.name
    }

    fn rebuilds(&self) -> bool {
        self.rebuilds
    }

    fn apply(&self, conn: &Connection) -> Result<()> {
        Ok(conn.execute_batch(self.sql)?)
    }
}

/// A database's whole history: the shape a new file starts from, the version
/// that shape stands for, and every step since.
pub struct Schema<'a, C = Step> {
    /// Names the database in an error, "the core database" or a module's id.
    pub name: &'a str,
    pub baseline: &'a str,
    pub baseline_version: u32,
    pub steps: &'a [C],
    /// Brings a database written before versioning existed (tables present,
    /// `user_version` still 0) up to the baseline. `None` refuses such a file.
    pub legacy: Option<Legacy<'a>>,
}

/// How a [`Schema`] adopts a database from before versioning.
pub enum Legacy<'a> {
    /// Idempotent SQL, such as the `IF NOT EXISTS` batch a module ran on every
    /// boot before it had steps.
    Sql(&'a str),
    Code(fn(&Connection) -> Result<()>),
}

impl<C> Schema<'_, C> {
    /// The version a database holds once every step has run.
    pub fn latest(&self) -> u32 {
        self.baseline_version + self.steps.len() as u32
    }
}

/// What [`migrate`] found and did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Migrated {
    Current,
    Created,
    Upgraded { from: u32, to: u32 },
}

/// Brings the database behind `conn` to `schema.latest()`.
///
/// A database already there is left untouched. One written by a newer build is
/// refused rather than read with the wrong shape. Before upgrading an existing
/// file, `path` (when given) is copied beside it with `VACUUM INTO`, keeping the
/// last [`crate::KEPT_SNAPSHOTS`]; a copy that cannot be made is logged and the upgrade
/// goes on, so a full disk does not stop the server from starting.
pub fn migrate<C: Change>(
    conn: &mut Connection,
    schema: &Schema<'_, C>,
    path: Option<&Path>,
) -> Result<Migrated> {
    let found = user_version(conn)?;
    match found.cmp(&schema.latest()) {
        Ordering::Equal => Ok(Migrated::Current),
        Ordering::Greater => bail!(
            "{} is at schema version {found}, written by a newer KROMA than this one \
             (which knows up to {}); update KROMA, or restore a backup this version made",
            schema.name,
            schema.latest()
        ),
        Ordering::Less if is_new(conn, found)? => start(conn, schema),
        Ordering::Less => {
            if let Some(path) = path {
                snapshots::snapshot(conn, path, found);
            }
            upgrade(conn, schema, found)
        }
    }
}

fn start<C: Change>(conn: &mut Connection, schema: &Schema<'_, C>) -> Result<Migrated> {
    create(conn, schema)?;
    apply_steps(conn, schema, schema.baseline_version)?;
    Ok(Migrated::Created)
}

fn upgrade<C: Change>(
    conn: &mut Connection,
    schema: &Schema<'_, C>,
    found: u32,
) -> Result<Migrated> {
    let from = match found {
        0 => adopt(conn, schema)?,
        version if version < schema.baseline_version => bail!(
            "{} is at schema version {found}, older than this KROMA can upgrade from \
             ({}); open it with an earlier release first",
            schema.name,
            schema.baseline_version
        ),
        version => version,
    };
    apply_steps(conn, schema, from)?;
    Ok(Migrated::Upgraded {
        from: found,
        to: schema.latest(),
    })
}

fn adopt<C>(conn: &Connection, schema: &Schema<'_, C>) -> Result<u32> {
    let adopted = match &schema.legacy {
        None => bail!("{} has tables but no schema version", schema.name),
        Some(Legacy::Sql(sql)) => conn.execute_batch(sql).map_err(Into::into),
        Some(Legacy::Code(code)) => code(conn),
    };
    adopted.with_context(|| format!("{} could not adopt its legacy schema", schema.name))?;
    conn.pragma_update(None, "user_version", schema.baseline_version)?;
    Ok(schema.baseline_version)
}

/// The database's `PRAGMA user_version`, the schema version [`migrate`] keeps.
pub fn user_version(conn: &Connection) -> Result<u32> {
    Ok(conn.query_row("PRAGMA user_version", [], |r| r.get(0))?)
}

fn is_new(conn: &Connection, found: u32) -> Result<bool> {
    Ok(found == 0 && !has_tables(conn)?)
}

fn has_tables(conn: &Connection) -> Result<bool> {
    Ok(conn.query_row(
        "SELECT EXISTS (SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%')",
        [],
        |r| r.get(0),
    )?)
}

fn create<C>(conn: &mut Connection, schema: &Schema<'_, C>) -> Result<()> {
    let tx = conn.transaction()?;
    tx.execute_batch(schema.baseline)
        .with_context(|| format!("{} could not create its baseline", schema.name))?;
    tx.pragma_update(None, "user_version", schema.baseline_version)?;
    tx.commit()?;
    Ok(())
}

fn apply_steps<C: Change>(conn: &mut Connection, schema: &Schema<'_, C>, from: u32) -> Result<()> {
    let done = (from - schema.baseline_version) as usize;
    for (at, step) in schema.steps.iter().enumerate().skip(done) {
        let version = schema.baseline_version + at as u32 + 1;
        apply(conn, step, version)
            .with_context(|| format!("{} step {version} ({}) failed", schema.name, step.name()))?;
    }
    Ok(())
}

fn apply(conn: &mut Connection, step: &impl Change, version: u32) -> Result<()> {
    if step.rebuilds() {
        conn.execute_batch("PRAGMA foreign_keys = OFF")?;
    }
    let applied = run(conn, step, version);
    if step.rebuilds() {
        conn.execute_batch("PRAGMA foreign_keys = ON")?;
    }
    applied
}

fn run(conn: &mut Connection, step: &impl Change, version: u32) -> Result<()> {
    let tx = conn.transaction()?;
    let dangling = dangling_rows(&tx, step)?;
    step.apply(&tx)?;
    let broken = dangling_rows(&tx, step)? - dangling;
    if broken > 0 {
        bail!("{broken} rows point at a row the step removed");
    }
    tx.pragma_update(None, "user_version", version)?;
    tx.commit()?;
    Ok(())
}

fn dangling_rows(conn: &Connection, step: &impl Change) -> rusqlite::Result<i64> {
    if !step.rebuilds() {
        return Ok(0);
    }
    conn.query_row("SELECT COUNT(*) FROM pragma_foreign_key_check", [], |r| r.get(0))
}

#[cfg(test)]
mod tests;
