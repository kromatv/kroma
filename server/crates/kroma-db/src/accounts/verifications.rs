//! Email verifications: the single-use link an admin mints so an address proves
//! its mailbox. Unlike a credential reset there is no code: reaching the mailbox
//! is itself the proof, so the link alone suffices. The row pins the address it
//! was minted for, and confirming verifies nothing once the account's address no
//! longer matches it (ADMIN-87).

use anyhow::Result;
use kroma_primitives::now_secs;
use rusqlite::{params, Row};

use crate::{now_or_blank, Pool, Statements};

pub struct EmailVerification {
    pub token: String,
    pub user_id: String,
    pub email: String,
    pub created_by: Option<String>,
    pub created_at: String,
    pub expires_at: i64,
    pub used_at: Option<String>,
}

impl EmailVerification {
    pub fn open_at(&self, now: i64) -> bool {
        self.used_at.is_none() && self.expires_at > now
    }
}

fn row_to_verification(r: &Row) -> rusqlite::Result<EmailVerification> {
    Ok(EmailVerification {
        token: r.get(0)?,
        user_id: r.get(1)?,
        email: r.get(2)?,
        created_by: r.get(3)?,
        created_at: r.get(4)?,
        expires_at: r.get(5)?,
        used_at: r.get(6)?,
    })
}

/// Mint a verification for `user_id`'s current address, replacing any unused one.
pub fn create_verification(
    pool: &Pool,
    token: &str,
    user_id: &str,
    email: &str,
    created_by: &str,
    expires_at: i64,
) -> Result<()> {
    let conn = pool.get()?;
    conn.execute(
        "DELETE FROM email_verifications WHERE user_id = ?1 AND used_at IS NULL",
        params![user_id],
    )?;
    conn.execute(
        "INSERT INTO email_verifications (token,user_id,email,created_by,created_at,expires_at,used_at) \
         VALUES (?1,?2,?3,?4,?5,?6,NULL)",
        params![token, user_id, email, created_by, now_or_blank(), expires_at],
    )?;
    Ok(())
}

const BY_TOKEN: &str = "SELECT token,user_id,email,created_by,created_at,expires_at,used_at \
    FROM email_verifications WHERE token = ?1";

/// Fetch one verification by token, whatever its state.
pub fn get_verification(pool: &Pool, token: &str) -> Result<Option<EmailVerification>> {
    pool.query_optional(BY_TOKEN, params![token], row_to_verification)
}

/// Confirm a verification: mark the address verified and the token used, only
/// while the token is unused, unexpired and the account's address is still the
/// one the link was minted for. Returns the verified user id, or `None`.
pub fn confirm_verification(pool: &Pool, token: &str) -> Result<Option<String>> {
    let conn = pool.get()?;
    let now = now_secs();
    let user_id: Option<String> = conn.optional_value(
        "UPDATE users SET email_verified_at = ?2 \
             WHERE id = (SELECT user_id FROM email_verifications \
                         WHERE token = ?1 AND used_at IS NULL AND expires_at > ?2) \
               AND email = (SELECT email FROM email_verifications WHERE token = ?1) \
             RETURNING id",
        params![token, now],
    )?;
    if user_id.is_some() {
        conn.execute(
            "UPDATE email_verifications SET used_at = ?2 WHERE token = ?1",
            params![token, now_or_blank()],
        )?;
    }
    Ok(user_id)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::test_support::*;

    #[test]
    fn verifications_create_get_and_confirm() {
        let p = pool();
        let owner = mk_user(&p, "o@b.c", "owner");
        let user = mk_user(&p, "u@b.c", "user");
        create_verification(&p, "tok1", &user.id, "u@b.c", &owner.id, FUTURE).unwrap();

        let got = get_verification(&p, "tok1").unwrap().unwrap();
        assert_eq!((got.token.as_str(), &got.user_id), ("tok1", &user.id));
        assert_eq!(got.email, "u@b.c");
        assert!(got.open_at(FUTURE - 1));
        assert!(!got.open_at(FUTURE));

        let uid = confirm_verification(&p, "tok1").unwrap().unwrap();
        assert_eq!(uid, user.id);
        assert!(!get_verification(&p, "tok1").unwrap().unwrap().open_at(0));
        assert!(confirm_verification(&p, "tok1").unwrap().is_none());
    }

    #[test]
    fn a_new_verification_replaces_the_unused_one() {
        let p = pool();
        let owner = mk_user(&p, "o@b.c", "owner");
        let user = mk_user(&p, "u@b.c", "user");
        create_verification(&p, "tok1", &user.id, "u@b.c", &owner.id, FUTURE).unwrap();
        create_verification(&p, "tok2", &user.id, "u@b.c", &owner.id, FUTURE).unwrap();

        assert!(get_verification(&p, "tok1").unwrap().is_none());
        assert!(get_verification(&p, "tok2").unwrap().is_some());
    }

    #[test]
    fn an_expired_verification_cannot_be_confirmed() {
        let p = pool();
        let owner = mk_user(&p, "o@b.c", "owner");
        let user = mk_user(&p, "u@b.c", "user");
        create_verification(&p, "old", &user.id, "u@b.c", &owner.id, 1).unwrap();

        assert!(confirm_verification(&p, "old").unwrap().is_none());
    }

    #[test]
    fn a_changed_address_verifies_nothing() {
        let p = pool();
        let owner = mk_user(&p, "o@b.c", "owner");
        let user = mk_user(&p, "u@b.c", "user");
        create_verification(&p, "tok", &user.id, "u@b.c", &owner.id, FUTURE).unwrap();
        crate::accounts::set_user_email(&p, &user.id, "new@b.c").unwrap();

        assert!(confirm_verification(&p, "tok").unwrap().is_none());
        assert!(get_verification(&p, "tok").unwrap().unwrap().used_at.is_none());
    }

    #[test]
    fn changing_the_address_clears_the_verified_state() {
        let p = pool();
        let owner = mk_user(&p, "o@b.c", "owner");
        let user = mk_user(&p, "u@b.c", "user");
        create_verification(&p, "tok", &user.id, "u@b.c", &owner.id, FUTURE).unwrap();
        confirm_verification(&p, "tok").unwrap();
        assert!(email_verified(&p, &user.id));

        crate::accounts::set_user_email(&p, &user.id, "new@b.c").unwrap();
        assert!(!email_verified(&p, &user.id));
    }

    fn email_verified(p: &Pool, id: &str) -> bool {
        p.value(
            "SELECT email_verified_at IS NOT NULL FROM users WHERE id = ?1",
            params![id],
        )
        .unwrap()
    }
}
