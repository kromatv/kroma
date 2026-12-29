//! How far back a database is still read: what lets an older build open the file
//! a newer one upgraded, instead of a copy from before with everything since
//! missing.

use anyhow::{bail, Error, Result};
use rusqlite::Connection;

use super::{Migrated, Schema};
use crate::Statements;

pub(super) fn note<C>(conn: &Connection, schema: &Schema<'_, C>) -> Result<()> {
    if let Some(oldest) = schema.readable_from {
        conn.execute(
            "INSERT OR REPLACE INTO schema_history (version, readable_from, at) \
             VALUES (?1, ?2, CAST(strftime('%s', 'now') AS INTEGER))",
            [schema.latest(), oldest],
        )?;
    }
    Ok(())
}

pub(super) fn needs_a_copy<C>(schema: &Schema<'_, C>, found: u32) -> bool {
    schema.readable_from.is_none_or(|oldest| oldest > found)
}

pub(super) fn go_on_without_a_copy<C>(
    schema: &Schema<'_, C>,
    found: u32,
    error: Error,
) -> Result<()> {
    let name = schema.name;
    if needs_a_copy(schema, found) {
        return Err(error.context(format!(
            "{name} was left at version {found}: this upgrade cannot be undone without a copy of it, \
             and none could be kept; free some space beside it and start KROMA again",
        )));
    }
    tracing::warn!("{name} is upgraded without a copy of it: {error:#}");
    Ok(())
}

pub(super) fn open_newer<C>(
    conn: &Connection,
    schema: &Schema<'_, C>,
    found: u32,
) -> Result<Migrated> {
    let (name, latest) = (schema.name, schema.latest());
    if noted(conn, found).is_none_or(|oldest| oldest > latest) {
        bail!(
            "{name} is at schema version {found}, written by a newer KROMA than this one \
             (which knows up to {latest}); update KROMA, or restore a backup this version made",
        );
    }
    tracing::warn!("{name} is at schema version {found}; this KROMA knows {latest} and still reads it");
    Ok(Migrated::Current)
}

fn noted(conn: &Connection, version: u32) -> Option<u32> {
    conn.optional_value(
        "SELECT readable_from FROM schema_history WHERE version = ?1",
        [version],
    )
    .ok()
    .flatten()
}

#[cfg(test)]
mod tests;
