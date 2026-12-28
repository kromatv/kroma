//! A signed-in session, and revoking the ones that are not this device.

use anyhow::Result;
use kroma_primitives::now_secs;
use rusqlite::{params, Connection, TransactionBehavior};

use kroma_domain::User;

use super::access_tokens::{touch_access_token, DeviceHints};
use super::stored_token::{device_id, stored};
use crate::admin::mark_last_seen;
use crate::rows::row_to_user;
use crate::{now_or_blank, Pool, Statements};

/// `access_token` records the device credential this session was minted from,
/// so the account's session list can flag the current device. The user's
/// expired sessions go in the same call, so renewing never piles them up.
/// An error for an account that waits on an invitation (ACCT-95).
pub fn create_session(
    pool: &Pool,
    token: &str,
    user_id: &str,
    expires_at: i64,
    access_token: Option<&str>,
) -> Result<()> {
    insert_session(&*pool.get()?, token, user_id, expires_at, access_token)
}

/// A device trading its credential for a fresh session, in one IMMEDIATE
/// transaction so the exchange waits on a single commit: the account and the
/// device are stamped as seen, the device takes the labels `hints` carry, and
/// the session is stored as [`create_session`] stores it.
pub fn renew_session(
    pool: &Pool,
    token: &str,
    user_id: &str,
    expires_at: i64,
    access_token: &str,
    hints: &DeviceHints,
) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    mark_last_seen(&tx, user_id)?;
    touch_access_token(&tx, access_token, hints)?;
    insert_session(&tx, token, user_id, expires_at, Some(access_token))?;
    tx.commit()?;
    Ok(())
}

fn insert_session(
    conn: &Connection,
    token: &str,
    user_id: &str,
    expires_at: i64,
    access_token: Option<&str>,
) -> Result<()> {
    conn.execute(
        "DELETE FROM sessions WHERE user_id = ?1 AND expires_at <= ?2",
        params![user_id, now_secs()],
    )?;
    let written = conn.execute(
        "INSERT INTO sessions (token,user_id,created_at,expires_at,access_token) \
         SELECT ?1,?2,?3,?4,?5 \
         WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = ?2 AND waiting = 1)",
        params![stored(token), user_id, now_or_blank(), expires_at, access_token.map(stored)],
    )?;
    anyhow::ensure!(written == 1, "an account that waits holds no session");
    Ok(())
}

/// The non-secret `short_hash` of the device credential a live session was
/// minted from, so the handler never touches the raw token. `None` when the
/// session predates parent-token tracking.
pub fn session_device_id(pool: &Pool, token: &str) -> Result<Option<String>> {
    let access = pool
        .optional_value::<Option<String>>(
            "SELECT access_token FROM sessions WHERE token = ?1",
            params![stored(token)],
        )?
        .flatten();
    Ok(access.map(|kept| device_id(&kept)))
}

/// A session that has not expired, and the account it signs in.
#[derive(Debug, Clone)]
pub struct LiveSession {
    pub user: User,
    /// Unix seconds.
    pub expires_at: i64,
}

/// Resolve a session token to its user; expired sessions resolve to `None`,
/// and so does any session of an account that waits on an invitation.
pub fn session_user(pool: &Pool, token: &str) -> Result<Option<User>> {
    Ok(live_session(pool, token)?.map(|live| live.user))
}

/// [`session_user`], with when the session expires.
pub fn live_session(pool: &Pool, token: &str) -> Result<Option<LiveSession>> {
    let now = now_secs();
    pool.query_optional(
        "SELECT u.id,u.email,u.username,u.avatar_url,u.created_at,u.permissions,u.language,(u.pin_hash IS NOT NULL),u.audio_language,u.subtitle_language,u.libraries,s.expires_at \
         FROM sessions s JOIN users u ON u.id = s.user_id \
         WHERE s.token = ?1 AND s.expires_at > ?2 AND u.waiting = 0",
        params![stored(token), now],
        |r| {
            Ok(LiveSession {
                user: row_to_user(r)?,
                expires_at: r.get(11)?,
            })
        },
    )
}

pub fn delete_session(pool: &Pool, token: &str) -> Result<()> {
    pool.write(
        "DELETE FROM sessions WHERE token = ?1",
        params![stored(token)],
    )
}

/// Moves the session `token`, with the device it was minted from, to the account
/// that took the place of `user`: the one with the same email, when `user` itself
/// is gone. A restore replaces an account this way, and whoever ran it stays
/// signed in. Does nothing while `user` is still there.
pub fn follow_replaced_account(pool: &Pool, user: &User, token: &str) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction_with_behavior(TransactionBehavior::Immediate)?;
    let heir: Option<String> = tx.optional_value(
        "SELECT id FROM users WHERE email = ?1 AND NOT EXISTS (SELECT 1 FROM users WHERE id = ?2)",
        params![user.email, user.id],
    )?;
    if let Some(heir) = heir {
        let moved = params![heir, stored(token), user.id];
        tx.execute(
            "UPDATE access_tokens SET user_id = ?1 WHERE user_id = ?3 \
             AND token = (SELECT access_token FROM sessions WHERE token = ?2)",
            moved,
        )?;
        tx.execute(
            "UPDATE sessions SET user_id = ?1 WHERE user_id = ?3 AND token = ?2",
            moved,
        )?;
    }
    tx.commit()?;
    Ok(())
}

/// Drop every session and device token except `keep_token` and the device it
/// was minted from, so a rotated password evicts any stolen credential while
/// the caller stays signed in. An unknown `keep_token` revokes everything
/// (fail-closed).
pub fn revoke_other_sessions(pool: &Pool, user_id: &str, keep_token: &str) -> Result<()> {
    let conn = pool.get()?;
    let keep_token = stored(keep_token);
    let keep_device: Option<String> = conn
        .optional_value::<Option<String>>(
            "SELECT access_token FROM sessions WHERE token = ?1",
            params![keep_token],
        )?
        .flatten();
    conn.execute(
        "DELETE FROM sessions WHERE user_id = ?1 AND token <> ?2",
        params![user_id, keep_token],
    )?;
    match keep_device {
        Some(dev) => conn.execute(
            "DELETE FROM access_tokens WHERE user_id = ?1 AND token <> ?2",
            params![user_id, dev],
        )?,
        None => conn.execute(
            "DELETE FROM access_tokens WHERE user_id = ?1",
            params![user_id],
        )?,
    };
    Ok(())
}

/// Drop every session and device token for the user. A completed credential
/// reset evicts everything, so a stolen credential dies with the old password.
pub fn revoke_all_sessions(pool: &Pool, user_id: &str) -> Result<()> {
    let conn = pool.get()?;
    conn.execute("DELETE FROM sessions WHERE user_id = ?1", params![user_id])?;
    conn.execute(
        "DELETE FROM access_tokens WHERE user_id = ?1",
        params![user_id],
    )?;
    Ok(())
}

#[cfg(test)]
mod replaced;
#[cfg(test)]
mod tests;
