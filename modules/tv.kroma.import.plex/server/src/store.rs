//! What the importer keeps, in its own database: the sign-ins, and what each
//! one opens. Nothing here is in the core database, so removing the module
//! removes every token (MOD-106).

mod pending;
mod readers;
mod sign_ins;

use anyhow::Result;
use kroma_module_sdk::db::{Migrations, Pool, Step};
use kroma_module_sdk::primitives::random_token;

pub(crate) use pending::{drop_pending, open_pending, pending, sweep_pending, Pending};
pub(crate) use readers::{keep_readers, keep_unlocked, reader_token, unlocked};
pub(crate) use sign_ins::{
    forget, keep_sign_in, server, servers, set_route, sign_in, Finished, ServerRow, SignIn,
};

const SCHEMA: Migrations = kroma_module_sdk::migrations!();

pub(crate) const MIGRATIONS: &str = SCHEMA.baseline;

/// Every change to this module's database since [`MIGRATIONS`], oldest first.
pub(crate) const STEPS: &[Step] = SCHEMA.steps;

#[derive(Debug, Clone, Copy)]
pub(crate) struct ServerKey<'a> {
    pub sign_in: &'a str,
    pub server: &'a str,
}

/// The identifier plex.tv knows this install by, made once and kept.
pub(crate) fn client_id(pool: &Pool) -> Result<String> {
    let conn = pool.get()?;
    conn.execute(
        "INSERT INTO client (id) SELECT ?1 WHERE NOT EXISTS (SELECT 1 FROM client)",
        [random_token()],
    )?;
    Ok(
        conn.query_row("SELECT id FROM client ORDER BY rowid LIMIT 1", (), |row| {
            row.get(0)
        })?,
    )
}

#[cfg(test)]
mod tests;
