//! A signed-in session, and revoking the ones that are not this device.

use anyhow::Result;
use rusqlite::{params, Connection, OptionalExtension, TransactionBehavior};

use kroma_domain::User;

use super::access_tokens::{touch_access_token, DeviceHints};
use super::stored_token::{device_id, stored};
use crate::admin::mark_last_seen;
use crate::rows::row_to_user;
use crate::{now_or_blank, Pool};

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
        params![user_id, time::OffsetDateTime::now_utc().unix_timestamp()],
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
    let conn = pool.get()?;
    let access = conn
        .query_row(
            "SELECT access_token FROM sessions WHERE token = ?1",
            params![stored(token)],
            |r| r.get::<_, Option<String>>(0),
        )
        .optional()?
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
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    let found = pool
        .get()?
        .query_row(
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
        .optional()?;
    Ok(found)
}

pub fn delete_session(pool: &Pool, token: &str) -> Result<()> {
    let conn = pool.get()?;
    conn.execute("DELETE FROM sessions WHERE token = ?1", params![stored(token)])?;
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
        .query_row(
            "SELECT access_token FROM sessions WHERE token = ?1",
            params![keep_token],
            |r| r.get::<_, Option<String>>(0),
        )
        .optional()?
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
mod tests;
