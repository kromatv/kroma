//! The failed PIN guesses behind the profile-switch cooldown.

use anyhow::Result;
use rusqlite::{params, OptionalExtension};

use crate::Pool;

/// Where an account stands with the PIN gate: the wrong guesses on record, and
/// the unix second the cooldown they earned runs out (`0` = none). The caller
/// owns the clock and the policy; this is only what was written down.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq)]
pub struct PinAttempts {
    pub fails: i64,
    pub locked_until: i64,
}

/// An account nobody has guessed at reads as [`PinAttempts::default`].
pub fn pin_attempts(pool: &Pool, user_id: &str) -> Result<PinAttempts> {
    let conn = pool.get()?;
    let recorded = conn
        .query_row(
            "SELECT fails, locked_until FROM pin_attempts WHERE user_id = ?1",
            params![user_id],
            read_attempts,
        )
        .optional()?;
    Ok(recorded.unwrap_or_default())
}

/// The gate's rule for one guess: how many wrong ones it allows, the unix
/// second it is now, and the second a cooldown armed now runs out.
#[derive(Debug, Clone, Copy)]
pub struct PinRule {
    pub max_fails: i64,
    pub now: i64,
    pub locked_until: i64,
}

/// Spends one guess before it is checked and answers with the account's
/// standing after it, or `None` while a cooldown runs, when the guess must not
/// be checked at all. A right guess is expected to clear the record.
///
/// One statement, so guesses in flight together each take their own place in
/// the allowance. The one that reaches `max_fails` arms the cooldown and is
/// still checked; one that arrives after a cooldown ran out counts on top of
/// the old ones and re-arms it.
pub fn reserve_pin_attempt(
    pool: &Pool,
    user_id: &str,
    rule: PinRule,
) -> Result<Option<PinAttempts>> {
    let conn = pool.get()?;
    let reserved = conn
        .query_row(
            "INSERT INTO pin_attempts (user_id, fails, locked_until) \
             VALUES (?1, 1, CASE WHEN 1 >= ?2 THEN ?4 ELSE 0 END) \
             ON CONFLICT(user_id) DO UPDATE SET \
                fails = fails + 1, \
                locked_until = CASE WHEN fails + 1 >= ?2 THEN ?4 ELSE locked_until END \
             WHERE locked_until <= ?3 \
             RETURNING fails, locked_until",
            params![user_id, rule.max_fails, rule.now, rule.locked_until],
            read_attempts,
        )
        .optional()?;
    Ok(reserved)
}

pub fn clear_pin_attempts(pool: &Pool, user_id: &str) -> Result<()> {
    let conn = pool.get()?;
    conn.execute(
        "DELETE FROM pin_attempts WHERE user_id = ?1",
        params![user_id],
    )?;
    Ok(())
}

fn read_attempts(row: &rusqlite::Row) -> rusqlite::Result<PinAttempts> {
    Ok(PinAttempts {
        fails: row.get(0)?,
        locked_until: row.get(1)?,
    })
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::accounts::test_support::*;

    const NOW: i64 = 1_000;
    const UNTIL: i64 = 9_999_999_999;
    const RULE: PinRule = PinRule {
        max_fails: 5,
        now: NOW,
        locked_until: UNTIL,
    };

    fn reserve(p: &Pool, uid: &str) -> Option<PinAttempts> {
        reserve_pin_attempt(p, uid, RULE).unwrap()
    }

    #[test]
    fn an_account_nobody_has_guessed_at_has_nothing_on_record() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");

        assert_eq!(pin_attempts(&p, &u.id).unwrap(), PinAttempts::default());
        assert_eq!(pin_attempts(&p, "nobody").unwrap(), PinAttempts::default());
    }

    #[test]
    fn the_cooldown_arms_on_the_guess_that_reaches_the_limit() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        for _ in 1..RULE.max_fails {
            reserve(&p, &u.id);
        }

        let tripped = reserve(&p, &u.id);

        assert_eq!(
            tripped,
            Some(PinAttempts {
                fails: RULE.max_fails,
                locked_until: UNTIL
            })
        );
        assert_eq!(pin_attempts(&p, &u.id).unwrap(), tripped.unwrap());
    }

    #[test]
    fn no_guess_is_spent_while_a_cooldown_runs() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        for _ in 0..RULE.max_fails {
            reserve(&p, &u.id);
        }

        let refused = reserve(&p, &u.id);

        assert_eq!(refused, None);
        assert_eq!(pin_attempts(&p, &u.id).unwrap().fails, RULE.max_fails);
    }

    #[test]
    fn a_guess_after_the_cooldown_ran_out_re_arms_it() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        let ran_out = PinRule {
            locked_until: NOW,
            ..RULE
        };
        for _ in 0..RULE.max_fails {
            reserve_pin_attempt(&p, &u.id, ran_out).unwrap();
        }

        let again = reserve(&p, &u.id);

        assert_eq!(
            again,
            Some(PinAttempts {
                fails: RULE.max_fails + 1,
                locked_until: UNTIL
            })
        );
    }

    #[test]
    fn clearing_the_record_gives_the_next_guess_the_whole_allowance_back() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        for _ in 0..RULE.max_fails {
            reserve(&p, &u.id);
        }

        clear_pin_attempts(&p, &u.id).unwrap();

        assert_eq!(pin_attempts(&p, &u.id).unwrap(), PinAttempts::default());
        assert_eq!(
            reserve(&p, &u.id),
            Some(PinAttempts {
                fails: 1,
                locked_until: 0
            })
        );
    }

    #[test]
    fn a_cooldown_is_still_standing_when_the_database_is_opened_again() {
        let (first, dir) = pool().into_parts();
        let u = mk_user(&first, "a@b.c", "alice");
        for _ in 0..RULE.max_fails {
            reserve(&first, &u.id);
        }
        drop(first);

        let reopened = crate::init(&dir.path().join("kroma.db")).unwrap();

        let recorded = pin_attempts(&reopened, &u.id).unwrap();
        assert_eq!(recorded.fails, RULE.max_fails);
        assert_eq!(recorded.locked_until, UNTIL);
    }

    #[test]
    fn a_deleted_account_takes_its_guesses_with_it() {
        let p = pool();
        let u = mk_user(&p, "a@b.c", "alice");
        reserve(&p, &u.id);

        p.get()
            .unwrap()
            .execute("DELETE FROM users WHERE id = ?1", params![u.id])
            .unwrap();

        assert_eq!(pin_attempts(&p, &u.id).unwrap(), PinAttempts::default());
    }
}
