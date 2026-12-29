//! Versioned migrations keyed on `PRAGMA user_version`: a fresh file starts from
//! a baseline, every later change is a numbered step, and an up-to-date database
//! costs one read of its header.

use std::cmp::Ordering;
use std::path::Path;

use anyhow::{bail, Context, Result};
use rusqlite::Connection;

#[cfg(not(target_family = "wasm"))]
use snapshots::copy::Draft;

use crate::Statements;

mod reach;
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
    /// Turns foreign keys off around the whole upgrade and checks them after the
    /// step: SQLite ignores the pragma inside a transaction, and rebuilding a
    /// table drops it while other tables still point at it. Rows that pointed
    /// at nothing before the step do not count against it. No step of that
    /// upgrade can count on a cascade.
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
    /// The oldest version whose build still reads the latest one. The upgrade
    /// writes it to the `schema_history` table, which a step must create, so an
    /// older build knows whether it may open the newer database. `None` writes
    /// nothing, and every older build refuses it.
    pub readable_from: Option<u32>,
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

    fn pending(&self, reached: Option<u32>) -> impl Iterator<Item = (u32, &C)> {
        let reached = reached.unwrap_or(self.baseline_version);
        (self.baseline_version + 1..)
            .zip(self.steps)
            .skip_while(move |(version, _)| *version <= reached)
    }
}

/// What [`migrate`] found and did.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Migrated {
    Current,
    Created,
    Upgraded { from: u32, to: u32 },
}

/// Brings the database behind `conn` to `schema.latest()`, every step or none:
/// a step that fails, or a power cut, leaves the version that was there.
///
/// A database already there is left untouched. One a newer build upgraded is
/// opened as it is when that build noted that this one still reads it, and
/// refused otherwise. Before upgrading an existing file, `path` (when given) is
/// copied beside it, keeping the last [`crate::KEPT_SNAPSHOTS`]. Without that copy
/// an upgrade that older builds could not read is refused, and any other goes on.
pub fn migrate<C: Change>(
    conn: &mut Connection,
    schema: &Schema<'_, C>,
    path: Option<&Path>,
) -> Result<Migrated> {
    migrate_past(conn, schema, |conn, found| {
        path.map_or(Ok(()), |path| snapshots::snapshot(conn, path, found))
    })
}

/// [`migrate`] for a server somebody waits for: the copy of the database at `path`
/// is made before the upgrade as there, and handed over for the caller to
/// [keep](Draft::keep) once it answers. An upgrade that older builds could not
/// read still waits for its copy to be on the disk.
#[cfg(not(target_family = "wasm"))]
pub fn migrate_at_once<C: Change>(
    conn: &mut Connection,
    schema: &Schema<'_, C>,
    path: &Path,
) -> Result<Option<Draft>> {
    let mut draft = None;
    migrate_past(conn, schema, |_, found| {
        let made = snapshots::drafted(path, found)?;
        if reach::needs_a_copy(schema, found) {
            return made.keep();
        }
        draft = Some(made);
        Ok(())
    })?;
    Ok(draft)
}

fn migrate_past<C: Change>(
    conn: &mut Connection,
    schema: &Schema<'_, C>,
    copy: impl FnOnce(&Connection, u32) -> Result<()>,
) -> Result<Migrated> {
    let found = user_version(conn)?;
    match found.cmp(&schema.latest()) {
        Ordering::Equal => Ok(Migrated::Current),
        Ordering::Greater => reach::open_newer(conn, schema, found),
        Ordering::Less if is_new(conn, found)? => start(conn, schema),
        Ordering::Less => {
            copy(conn, found).or_else(|error| reach::go_on_without_a_copy(schema, found, error))?;
            upgrade(conn, schema, found)
        }
    }
}

fn start<C: Change>(conn: &mut Connection, schema: &Schema<'_, C>) -> Result<Migrated> {
    take_steps(conn, schema, None)?;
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
    take_steps(conn, schema, Some(from))?;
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
    Ok(conn.value("PRAGMA user_version", [])?)
}

fn is_new(conn: &Connection, found: u32) -> Result<bool> {
    Ok(found == 0 && !has_tables(conn)?)
}

fn has_tables(conn: &Connection) -> Result<bool> {
    Ok(conn.value("SELECT EXISTS (SELECT 1 FROM sqlite_schema WHERE type = 'table' AND name NOT LIKE 'sqlite_%')", [])?)
}

fn take_steps<C: Change>(
    conn: &mut Connection,
    schema: &Schema<'_, C>,
    reached: Option<u32>,
) -> Result<()> {
    if !schema.pending(reached).any(|(_, step)| step.rebuilds()) {
        return all_or_none(conn, schema, reached);
    }
    conn.execute_batch("PRAGMA foreign_keys = OFF")?;
    let taken = all_or_none(conn, schema, reached);
    conn.execute_batch("PRAGMA foreign_keys = ON")?;
    taken
}

fn all_or_none<C: Change>(
    conn: &mut Connection,
    schema: &Schema<'_, C>,
    reached: Option<u32>,
) -> Result<()> {
    let tx = conn.transaction()?;
    if reached.is_none() {
        create(&tx, schema)?;
    }
    for (version, step) in schema.pending(reached) {
        run(&tx, step)
            .with_context(|| format!("{} step {version} ({}) failed", schema.name, step.name()))?;
    }
    tx.pragma_update(None, "user_version", schema.latest())?;
    reach::note(&tx, schema)?;
    Ok(tx.commit()?)
}

fn create<C>(conn: &Connection, schema: &Schema<'_, C>) -> Result<()> {
    conn.execute_batch(schema.baseline)
        .with_context(|| format!("{} could not create its baseline", schema.name))
}

fn run(conn: &Connection, step: &impl Change) -> Result<()> {
    let dangling = dangling_rows(conn, step)?;
    step.apply(conn)?;
    let broken = dangling_rows(conn, step)? - dangling;
    if broken > 0 {
        bail!("{broken} rows point at a row the step removed");
    }
    Ok(())
}

fn dangling_rows(conn: &Connection, step: &impl Change) -> rusqlite::Result<i64> {
    if !step.rebuilds() {
        return Ok(0);
    }
    conn.value("SELECT COUNT(*) FROM pragma_foreign_key_check", [])
}

#[cfg(test)]
mod tests;
