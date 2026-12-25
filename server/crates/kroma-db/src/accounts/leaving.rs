//! An account its own holder deletes.

use anyhow::Result;
use rusqlite::{params, Connection, TransactionBehavior};

use crate::Pool;

/// What an account's holder meets on the way out: whether the account has a
/// password to prove itself with, and whether it is the only one left that
/// can run the server.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Leaving {
    pub password: bool,
    pub only_admin: bool,
}

const ONLY_ADMIN: &str = "WITH admins AS (\
     SELECT id, waiting FROM users \
     WHERE EXISTS (SELECT 1 FROM json_each(permissions) WHERE value = 'users.manage') \
       AND EXISTS (SELECT 1 FROM json_each(permissions) WHERE value = 'settings.manage')) \
     SELECT EXISTS (SELECT 1 FROM admins WHERE id = ?1) \
        AND NOT EXISTS (SELECT 1 FROM admins WHERE id <> ?1 AND waiting = 0)";

fn is_only_admin(conn: &Connection, user_id: &str) -> rusqlite::Result<bool> {
    conn.query_row(ONLY_ADMIN, params![user_id], |r| r.get(0))
}

/// `None` for an account that is gone.
pub fn leaving(pool: &Pool, user_id: &str) -> Result<Option<Leaving>> {
    let Some(hash) = super::user_password_hash(pool, user_id)? else {
        return Ok(None);
    };
    Ok(Some(Leaving {
        password: !hash.is_empty(),
        only_admin: is_only_admin(&*pool.get()?, user_id)?,
    }))
}

/// Deletes an account at its holder's own request, with every play the watch
/// history kept under its name (ACCT-30, ACCT-210). `false`, with nothing
/// written, while it is the only account able to run the server (ACCT-29).
pub fn delete_own_account(pool: &Pool, user_id: &str) -> Result<bool> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    if is_only_admin(&tx, user_id)? {
        return Ok(false);
    }
    tx.execute("DELETE FROM play_history WHERE user_id = ?1", [user_id])?;
    tx.execute("DELETE FROM users WHERE id = ?1", [user_id])?;
    tx.commit()?;
    Ok(true)
}

#[cfg(test)]
mod tests;
