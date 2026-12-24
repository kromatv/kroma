//! The row of an account that starts without a password: a member a provider
//! vouches for, or one that waits on its invitation.

use anyhow::Result;
use rusqlite::{params, Connection};

use kroma_domain::User;

use super::permissions_json;
use crate::rows::stored_library_scope;

pub(super) struct Passwordless<'a> {
    pub user: &'a User,
    pub email: Option<&'a str>,
    pub waiting: bool,
}

pub(super) fn insert_passwordless(conn: &Connection, row: &Passwordless) -> Result<()> {
    let user = row.user;
    conn.execute(
        "INSERT INTO users \
         (id,email,username,password_hash,avatar_url,permissions,created_at,libraries,waiting) \
         VALUES (?1,?2,?3,'',?4,?5,?6,?7,?8)",
        params![
            user.id,
            row.email,
            user.username,
            user.avatar_url,
            permissions_json(&user.permissions),
            user.created_at,
            stored_library_scope(&user.libraries)?,
            row.waiting
        ],
    )?;
    Ok(())
}
