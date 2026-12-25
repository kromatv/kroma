//! The long-lived device credential a session is minted from.

use anyhow::Result;
use rusqlite::{params, Connection, OptionalExtension};

use kroma_domain::{AppVersion, User};

use super::stored_token::{device_id, stored};
use crate::rows::row_to_user;
use crate::{now_or_blank, Pool};

/// What a device looked like on the request that minted or refreshed its
/// credential: the raw `User-Agent`, the language tag it asked for, the app
/// build it named, and the address and road it came by. Labels, never identity.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct DeviceHints {
    pub user_agent: Option<String>,
    pub language: Option<String>,
    pub app: Option<AppVersion>,
    pub address: Option<String>,
    pub via: Option<String>,
}

/// `pin_verified` is true when the token was minted through a strong check
/// (password login / correct PIN), so the exchange can skip the PIN on
/// subsequent silent refreshes. An error for an account that waits on an
/// invitation (ACCT-95).
pub fn create_access_token(
    pool: &Pool,
    token: &str,
    user_id: &str,
    expires_at: i64,
    pin_verified: bool,
    hints: &DeviceHints,
) -> Result<()> {
    let written = pool.execute(
        "INSERT INTO access_tokens (token,user_id,created_at,expires_at,pin_verified,last_seen,user_agent,language,app,address,via) \
         SELECT ?1,?2,?3,?4,?5,?3,?6,?7,?8,?9,?10 \
         WHERE NOT EXISTS (SELECT 1 FROM users WHERE id = ?2 AND waiting = 1)",
        params![
            stored(token),
            user_id,
            now_or_blank(),
            expires_at,
            pin_verified as i64,
            hints.user_agent,
            hints.language,
            hints.app.as_ref().map(AppVersion::header),
            hints.address,
            hints.via
        ],
    )?;
    anyhow::ensure!(written == 1, "an account that waits holds no device credential");
    Ok(())
}

pub struct AccessTokenRow {
    pub id: String,
    pub user_agent: Option<String>,
    pub created_at: String,
    pub last_seen: Option<String>,
    pub app: Option<AppVersion>,
    pub address: Option<String>,
    pub via: Option<String>,
}

/// A user's live (non-expired) device credentials, the one seen last first.
pub fn list_access_tokens(pool: &Pool, user_id: &str) -> Result<Vec<AccessTokenRow>> {
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    pool.query_map(
        "SELECT token,created_at,last_seen,user_agent,app,address,via FROM access_tokens \
         WHERE user_id = ?1 AND expires_at > ?2 \
         ORDER BY COALESCE(last_seen, created_at) DESC, created_at DESC",
        params![user_id, now],
        |r| {
            let kept: String = r.get(0)?;
            Ok(AccessTokenRow {
                id: device_id(&kept),
                created_at: r.get(1)?,
                last_seen: r.get(2)?,
                user_agent: r.get(3)?,
                app: r
                    .get::<_, Option<String>>(4)?
                    .as_deref()
                    .and_then(AppVersion::parse),
                address: r.get(5)?,
                via: r.get(6)?,
            })
        },
    )
}

/// What every live device credential seen at or after `since` (an ISO-8601
/// instant, which sorts lexicographically) last told us about itself. One row
/// per device, so the caller counts devices rather than requests.
pub fn devices_seen_since(pool: &Pool, since: &str) -> Result<Vec<DeviceHints>> {
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    pool.query_map(
        "SELECT user_agent,language FROM access_tokens \
         WHERE expires_at > ?1 AND last_seen IS NOT NULL AND last_seen >= ?2",
        params![now, since],
        |r| {
            Ok(DeviceHints {
                user_agent: r.get(0)?,
                language: r.get(1)?,
                ..DeviceHints::default()
            })
        },
    )
}

/// Revoke a device credential by its non-secret `short_hash(token)` id, also
/// deleting any live sessions minted from it so the device is signed out at
/// once. Scoped to `user_id`, so a caller can only revoke their own devices.
pub fn delete_access_token_by_id(pool: &Pool, user_id: &str, id: &str) -> Result<bool> {
    let conn = pool.get()?;
    let Some(token) = conn
        .query_row(
            "SELECT token FROM access_tokens WHERE user_id = ?1 AND substr(token, 1, 16) = ?2",
            params![user_id, id],
            |r| r.get::<_, String>(0),
        )
        .optional()?
    else {
        return Ok(false);
    };
    revoke(&conn, &token)?;
    Ok(true)
}

fn revoke(conn: &Connection, stored_token: &str) -> Result<()> {
    conn.execute(
        "DELETE FROM sessions WHERE access_token = ?1",
        params![stored_token],
    )?;
    conn.execute(
        "DELETE FROM access_tokens WHERE token = ?1",
        params![stored_token],
    )?;
    Ok(())
}

/// The user behind a non-expired access token, plus its `pin_verified` flag.
/// Never an account that waits on an invitation.
pub fn access_token_user(pool: &Pool, token: &str) -> Result<Option<(User, bool)>> {
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    pool.query_optional(
        "SELECT u.id,u.email,u.username,u.avatar_url,u.created_at,u.permissions,u.language,(u.pin_hash IS NOT NULL),u.audio_language,u.subtitle_language,u.libraries,a.pin_verified \
         FROM access_tokens a JOIN users u ON u.id = a.user_id \
         WHERE a.token = ?1 AND a.expires_at > ?2 AND u.waiting = 0",
        params![stored(token), now],
        |r| Ok((row_to_user(r)?, r.get::<_, i64>(11)? != 0)),
    )
}

/// The user behind a live device credential named by its non-secret
/// `short_hash(token)` id, the form a credential carried in a URL can spell.
/// `None` once the device is revoked, its credential has lapsed, or the account
/// is gone or waits on an invitation, so a URL-borne ticket stops working the
/// moment the device does.
pub fn access_token_user_by_id(pool: &Pool, id: &str) -> Result<Option<User>> {
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    pool.query_optional(
        "SELECT u.id,u.email,u.username,u.avatar_url,u.created_at,u.permissions,u.language,(u.pin_hash IS NOT NULL),u.audio_language,u.subtitle_language,u.libraries \
         FROM access_tokens a JOIN users u ON u.id = a.user_id \
         WHERE a.expires_at > ?1 AND substr(a.token, 1, 16) = ?2 AND u.waiting = 0",
        params![now, id],
        row_to_user,
    )
}

/// Stamp a device credential as seen now, re-labelling it with whatever the
/// caller sent this time; an absent header keeps the stored label rather than
/// blanking it.
pub fn touch_access_token(conn: &Connection, token: &str, hints: &DeviceHints) -> Result<()> {
    conn.execute(
        "UPDATE access_tokens SET last_seen = ?2, user_agent = COALESCE(?3, user_agent), \
         language = COALESCE(?4, language), app = COALESCE(?5, app), \
         address = COALESCE(?6, address), via = COALESCE(?7, via) WHERE token = ?1",
        params![
            stored(token),
            now_or_blank(),
            hints.user_agent,
            hints.language,
            hints.app.as_ref().map(AppVersion::header),
            hints.address,
            hints.via
        ],
    )?;
    Ok(())
}

pub fn set_access_pin_verified(pool: &Pool, token: &str, verified: bool) -> Result<()> {
    pool.write(
        "UPDATE access_tokens SET pin_verified = ?2 WHERE token = ?1",
        params![stored(token), verified as i64],
    )
}

const UNVERIFY_PIN: &str = "UPDATE access_tokens SET pin_verified = 0 WHERE user_id = ?1";

/// Re-lock every device: called when the PIN is set, rotated or cleared, so all
/// of them must re-confirm the new state.
pub fn reset_access_pin_verified(pool: &Pool, user_id: &str) -> Result<()> {
    pool.write(UNVERIFY_PIN, params![user_id])
}

/// Revoke a device credential, and every live session minted from it.
pub fn delete_access_token(pool: &Pool, token: &str) -> Result<()> {
    revoke(&*pool.get()?, &stored(token))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::test_support::*;
    use crate::accounts::{create_session, session_user};

    #[test]
    fn only_live_devices_touched_since_the_cutoff_are_counted() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");

        create_access_token(
            &p,
            "fresh",
            &u.id,
            FUTURE,
            false,
            &spoken("Kroma/1.0", "de-de"),
        )
        .unwrap();
        create_access_token(&p, "never-seen", &u.id, FUTURE, false, &ua("Chrome")).unwrap();
        create_access_token(&p, "expired", &u.id, 1, false, &ua("Tizen")).unwrap();
        p.execute(
            "UPDATE access_tokens SET last_seen = NULL WHERE token = ?1",
            [stored("never-seen")],
        )
        .unwrap();

        let seen = devices_seen_since(&p, "1970-01-01T00:00:00Z").unwrap();

        assert_eq!(seen, vec![spoken("Kroma/1.0", "de-de")]);
        assert!(devices_seen_since(&p, "2999-01-01T00:00:00Z")
            .unwrap()
            .is_empty());
    }

    #[test]
    fn a_device_keeps_the_app_it_last_named_until_it_names_another() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        let named = |app: &str| DeviceHints {
            app: AppVersion::parse(app),
            ..DeviceHints::default()
        };
        let app_of = |pool: &Pool| list_access_tokens(pool, &u.id).unwrap()[0].app.clone();
        create_access_token(&p, "tv", &u.id, FUTURE, false, &named("webos/0.1.38")).unwrap();
        let conn = p.get().unwrap();

        touch_access_token(&conn, "tv", &DeviceHints::default()).unwrap();
        let after_a_silent_request = app_of(&p);
        touch_access_token(&conn, "tv", &named("webos/0.1.39")).unwrap();
        let after_an_update = app_of(&p);

        assert_eq!(after_a_silent_request, AppVersion::parse("webos/0.1.38"));
        assert_eq!(after_an_update, AppVersion::parse("webos/0.1.39"));
    }

    #[test]
    fn access_tokens_lifecycle_and_pin_verified() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        create_access_token(&p, "at1", &u.id, FUTURE, false, &ua("Firefox")).unwrap();

        let (user, pin_verified) = access_token_user(&p, "at1").unwrap().unwrap();
        assert_eq!(user.id, u.id);
        assert!(!pin_verified);

        set_access_pin_verified(&p, "at1", true).unwrap();
        assert!(access_token_user(&p, "at1").unwrap().unwrap().1);
        reset_access_pin_verified(&p, &u.id).unwrap();
        assert!(!access_token_user(&p, "at1").unwrap().unwrap().1);

        let rows = list_access_tokens(&p, &u.id).unwrap();
        assert_eq!(rows.len(), 1);
        assert_eq!(rows[0].id, kroma_primitives::short_hash("at1"));
        assert!(
            rows[0].created_at.starts_with("20"),
            "{}",
            rows[0].created_at
        );
        assert_eq!(rows[0].user_agent.as_deref(), Some("Firefox"));

        let conn = p.get().unwrap();
        touch_access_token(&conn, "at1", &ua("Kroma/1.0 (iPhone 17 Pro; iOS 26.0)")).unwrap();
        touch_access_token(&conn, "at1", &DeviceHints::default()).unwrap();
        let rows = list_access_tokens(&p, &u.id).unwrap();
        assert_eq!(
            rows[0].user_agent.as_deref(),
            Some("Kroma/1.0 (iPhone 17 Pro; iOS 26.0)")
        );
        assert!(rows[0].last_seen.is_some());

        create_access_token(&p, "old-at", &u.id, 1, false, &DeviceHints::default()).unwrap();
        assert!(access_token_user(&p, "old-at").unwrap().is_none());
        assert_eq!(list_access_tokens(&p, &u.id).unwrap().len(), 1);

        delete_access_token(&p, "at1").unwrap();
        assert!(access_token_user(&p, "at1").unwrap().is_none());
    }

    #[test]
    fn a_device_id_resolves_to_its_account_until_the_device_is_revoked() {
        let p = pool();
        let alice = mk_user(&p, "a@b.c", "alice");
        create_access_token(&p, "at-alice", &alice.id, FUTURE, true, &ua("iPhone")).unwrap();
        create_access_token(&p, "lapsed", &alice.id, 1, true, &ua("Tizen")).unwrap();
        let id = kroma_primitives::short_hash("at-alice");

        let found = access_token_user_by_id(&p, &id).unwrap();

        assert_eq!(found.map(|u| u.id), Some(alice.id.clone()));
        assert!(access_token_user_by_id(&p, "deadbeefdeadbeef")
            .unwrap()
            .is_none());
        assert!(
            access_token_user_by_id(&p, &kroma_primitives::short_hash("lapsed"))
                .unwrap()
                .is_none()
        );
        delete_access_token(&p, "at-alice").unwrap();
        assert!(access_token_user_by_id(&p, &id).unwrap().is_none());
    }

    #[test]
    fn a_revoked_credential_takes_only_its_own_sessions_with_it() {
        let p = pool();
        let alice = mk_user(&p, "a@b.c", "alice");
        for (device, session) in [("phone", "phone-session"), ("tv", "tv-session")] {
            create_access_token(
                &p,
                device,
                &alice.id,
                FUTURE,
                true,
                &DeviceHints::default(),
            )
            .unwrap();
            create_session(&p, session, &alice.id, FUTURE, Some(device)).unwrap();
        }

        delete_access_token(&p, "phone").unwrap();

        assert!(session_user(&p, "phone-session").unwrap().is_none());
        assert!(session_user(&p, "tv-session").unwrap().is_some());
    }

    #[test]
    fn delete_access_token_by_id_scopes_to_owner_and_drops_sessions() {
        let p = pool();
        let alice = mk_user(&p, "a@b.c", "alice");
        let bob = mk_user(&p, "b@b.c", "bob");
        create_access_token(
            &p,
            "at-alice",
            &alice.id,
            FUTURE,
            true,
            &DeviceHints::default(),
        )
        .unwrap();
        create_session(&p, "sess-alice", &alice.id, FUTURE, Some("at-alice")).unwrap();

        let id = kroma_primitives::short_hash("at-alice");
        assert!(!delete_access_token_by_id(&p, &bob.id, &id).unwrap());
        assert!(delete_access_token_by_id(&p, &alice.id, &id).unwrap());
        assert!(access_token_user(&p, "at-alice").unwrap().is_none());
        assert!(session_user(&p, "sess-alice").unwrap().is_none());
        assert!(!delete_access_token_by_id(&p, &alice.id, "deadbeef").unwrap());
    }
}
