//! The user row: creating an account, finding one, and naming it.

use super::{
    now_or_blank, params, row_to_user, Connection, Permission, Pool, Result, Row, User,
};

use kroma_domain::PublicUser;

mod access_tokens;
mod credentials;
mod identities;
mod invites;
mod join_requests;
mod leaving;
mod passwordless;
mod pin_attempts;
mod preferences;
mod resets;
mod sessions;
mod stored_token;
mod taken;
mod verifications;
mod waiting;

#[cfg(test)]
mod test_support;

pub use access_tokens::*;
pub use credentials::*;
pub use identities::*;
pub use invites::*;
pub use join_requests::*;
pub use leaving::*;
pub use pin_attempts::*;
pub use preferences::*;
pub use resets::*;
pub use sessions::*;
pub use taken::*;
pub use verifications::*;
pub use waiting::*;

/// The id is random rather than derived from the email, so it isn't guessable.
/// The caller should pre-check the email to surface a clean 409; the `UNIQUE`
/// constraint is the hard guard.
pub fn create_user(
    pool: &Pool,
    email: &str,
    username: &str,
    password_hash: &str,
    permissions: &[Permission],
) -> Result<User> {
    let conn = pool.get()?;
    let user = with_avatar(&conn, minted_user(email, username, permissions))?;
    conn.execute(
        "INSERT INTO users (id,email,username,password_hash,avatar_url,permissions,created_at) \
         VALUES (?1,?2,?3,?4,?5,?6,?7)",
        params![
            user.id,
            user.email,
            user.username,
            password_hash,
            user.avatar_url,
            permissions_json(&user.permissions),
            user.created_at
        ],
    )?;
    Ok(user)
}

/// The owner of an empty server, with every permission: the emptiness test and
/// the grant are one statement, so two first registrations racing a fresh
/// database cannot both come out owner (ACCT-2).
///
/// `None` means another account got there first, which leaves this one an
/// ordinary signup needing an invite (ACCT-3). Nothing was written.
pub fn create_owner_if_first(
    pool: &Pool,
    email: &str,
    username: &str,
    password_hash: &str,
) -> Result<Option<User>> {
    let conn = pool.get()?;
    let user = with_avatar(&conn, minted_user(email, username, &Permission::all()))?;
    let granted = conn.execute(
        "INSERT INTO users (id,email,username,password_hash,avatar_url,permissions,created_at) \
         SELECT ?1,?2,?3,?4,?5,?6,?7 WHERE NOT EXISTS (SELECT 1 FROM users)",
        params![
            user.id,
            user.email,
            user.username,
            password_hash,
            user.avatar_url,
            permissions_json(&user.permissions),
            user.created_at
        ],
    )?;
    Ok((granted == 1).then_some(user))
}

fn minted_user(email: &str, username: &str, permissions: &[Permission]) -> User {
    User {
        id: kroma_primitives::short_hash(&format!(
            "user|{email}|{}",
            kroma_primitives::random_token()
        )),
        email: email.to_string(),
        username: username.to_string(),
        avatar_url: None,
        language: None,
        permissions: permissions.to_vec(),
        libraries: kroma_domain::LibraryScope::All,
        created_at: now_or_blank(),
        has_pin: false,
        audio_language: None,
        subtitle_language: None,
    }
}

/// The account as it is stored, wearing a picture of its own.
fn with_avatar(conn: &Connection, user: User) -> rusqlite::Result<User> {
    let avatar_url = Some(unworn_avatar(conn, &user.id)?);
    Ok(User { avatar_url, ..user })
}

fn permissions_json(permissions: &[Permission]) -> String {
    serde_json::to_string(permissions).unwrap_or_else(|_| "[\"playback\"]".into())
}

pub fn user_count(pool: &Pool) -> Result<i64> {
    pool.query_row("SELECT COUNT(*) FROM users", [], |r| r.get(0))
}

const BY_EMAIL: &str = "SELECT id,email,username,avatar_url,created_at,permissions,language,(pin_hash IS NOT NULL),audio_language,subtitle_language,libraries,password_hash FROM users WHERE email = ?1";

/// Matches the email case-insensitively; the second tuple field is the stored
/// password hash.
pub fn find_user_by_email(pool: &Pool, email: &str) -> Result<Option<(User, String)>> {
    pool.query_optional(BY_EMAIL, params![email], user_and_hash)
}

const BY_LOGIN: &str = "SELECT id,email,username,avatar_url,created_at,permissions,language,(pin_hash IS NOT NULL),audio_language,subtitle_language,libraries,password_hash FROM users \
    WHERE (email = ?1 COLLATE NOCASE OR username = ?1) AND waiting = 0 AND kids = 0 LIMIT 1";

/// `identifier` is either an email (case-insensitive) or a username, so the
/// profile picker, which only knows usernames, can log in. The second tuple
/// field is the stored password hash. An account that waits on an invitation
/// is never found: nobody signs in to it (ACCT-95).
pub fn find_user_by_login(pool: &Pool, identifier: &str) -> Result<Option<(User, String)>> {
    pool.query_optional(BY_LOGIN, params![identifier], user_and_hash)
}

fn user_and_hash(r: &Row<'_>) -> rusqlite::Result<(User, String)> {
    Ok((row_to_user(r)?, r.get(11)?))
}

const BY_ID: &str = "SELECT id,email,username,avatar_url,created_at,permissions,language,(pin_hash IS NOT NULL),audio_language,subtitle_language,libraries FROM users WHERE id = ?1";

pub fn user_by_id(pool: &Pool, id: &str) -> Result<Option<User>> {
    pool.query_optional(BY_ID, params![id], row_to_user)
}

/// The accounts a person can sign in to, oldest first. One that waits on an
/// invitation is not among them.
pub fn list_users(pool: &Pool) -> Result<Vec<PublicUser>> {
    pool.query_map(
        "SELECT id,username,avatar_url,(pin_hash IS NOT NULL) FROM users \
         WHERE waiting = 0 AND kids = 0 ORDER BY created_at",
        [],
        |r| {
            Ok(PublicUser {
                id: r.get(0)?,
                username: r.get(1)?,
                avatar_url: r.get(2)?,
                has_pin: r.get(3)?,
            })
        },
    )
}

const HOUSEHOLD: &str = "SELECT id,email,username,avatar_url,created_at,permissions,language,(pin_hash IS NOT NULL),audio_language,subtitle_language,libraries FROM users WHERE waiting = 0 ORDER BY created_at";

/// Every account a person can be, Kids profiles included, oldest first. One
/// that waits on an invitation is not among them.
pub fn household(pool: &Pool) -> Result<Vec<User>> {
    pool.query_map(HOUSEHOLD, [], row_to_user)
}

const SET_EMAIL: &str = "UPDATE users SET email = ?2, email_verified_at = NULL WHERE id = ?1";

/// The caller must pre-check for a duplicate to surface a clean 409; the
/// `UNIQUE COLLATE NOCASE` constraint is the atomic backstop, so a `rusqlite`
/// error here is that collision. Changing the address clears its verified
/// state: the proof belongs to the mailbox, not the account (ADMIN-87).
pub fn set_user_email(pool: &Pool, user_id: &str, email: &str) -> Result<()> {
    pool.write(SET_EMAIL, params![user_id, email])
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::test_support::*;

    #[test]
    fn create_user_count_and_lookups() {
        let p = pool();
        assert_eq!(user_count(&p).unwrap(), 0);
        let u = create_user(
            &p,
            "Alice@Example.com",
            "alice",
            "pw-hash",
            &[Permission::Playback, Permission::UsersManage],
        )
        .unwrap();
        assert_eq!(user_count(&p).unwrap(), 1);
        assert!(!u.id.is_empty());
        assert_eq!(
            u.permissions,
            vec![Permission::Playback, Permission::UsersManage]
        );
        assert!(!u.has_pin);

        let (found, hash) = find_user_by_email(&p, "alice@example.com")
            .unwrap()
            .unwrap();
        assert_eq!(found.id, u.id);
        assert_eq!(hash, "pw-hash");
        assert!(find_user_by_email(&p, "nobody@x.com").unwrap().is_none());

        assert_eq!(
            find_user_by_login(&p, "ALICE@example.com")
                .unwrap()
                .unwrap()
                .0
                .id,
            u.id
        );
        assert_eq!(find_user_by_login(&p, "alice").unwrap().unwrap().0.id, u.id);
        assert!(find_user_by_login(&p, "ghost").unwrap().is_none());

        assert_eq!(user_by_id(&p, &u.id).unwrap().unwrap().username, "alice");
        assert!(user_by_id(&p, "missing").unwrap().is_none());
        let list = list_users(&p).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!((&list[0].id, list[0].username.as_str()), (&u.id, "alice"));
        assert!(!list[0].has_pin);
    }

    #[test]
    fn an_account_arriving_after_the_first_is_not_granted_owner() {
        let p = pool();

        let owner = create_owner_if_first(&p, "first@test.dev", "first", "hash")
            .unwrap()
            .expect("the empty server is granted");
        let latecomer = create_owner_if_first(&p, "second@test.dev", "second", "hash").unwrap();

        assert_eq!(owner.permissions, Permission::all());
        assert!(latecomer.is_none());
        assert_eq!(user_count(&p).unwrap(), 1);
    }

    #[test]
    fn threads_racing_one_empty_server_leave_a_single_owner() {
        const RACERS: usize = 8;
        let p = pool();
        let shared = Pool::clone(&p);
        let gate = std::sync::Arc::new(std::sync::Barrier::new(RACERS));

        let racers: Vec<_> = (0..RACERS)
            .map(|n| {
                let pool = Pool::clone(&shared);
                let gate = std::sync::Arc::clone(&gate);
                std::thread::spawn(move || {
                    gate.wait();
                    create_owner_if_first(
                        &pool,
                        &format!("racer{n}@test.dev"),
                        &format!("racer{n}"),
                        "hash",
                    )
                    .unwrap()
                })
            })
            .collect();
        let granted: Vec<User> = racers
            .into_iter()
            .filter_map(|racer| racer.join().expect("a racer finished"))
            .collect();

        assert_eq!(granted.len(), 1, "{granted:?}");
        assert_eq!(granted[0].permissions, Permission::all());
        assert_eq!(user_count(&p).unwrap(), 1);
    }
}
