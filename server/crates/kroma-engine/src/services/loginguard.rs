//! In-memory brute-force guard for the password login endpoint, keyed by client IP.
//!
//! After [`MAX_FAILS`] consecutive failures from one IP, the lockout cooldown
//! doubles on each further breach (capped at [`MAX_COOLDOWN_SECS`]), throttling
//! an automated attack while barely affecting a user who mistypes a few times.
//!
//! Defence-in-depth only: process-local, best-effort, and secondary to the
//! PBKDF2 hash and any reverse-proxy/WAF limit. Mirrors the PIN lockout in
//! [`crate::api::pin`], but keyed by IP with an escalating window.

use std::collections::HashMap;
use std::sync::{LazyLock, Mutex, MutexGuard, PoisonError};

use kroma_primitives::now_secs;

// Failed logins allowed from one IP before the first lockout kicks in.
const MAX_FAILS: u32 = 5;
// Base lockout window, applied once `MAX_FAILS` is reached.
const BASE_COOLDOWN_SECS: i64 = 60;
// Ceiling for the doubling backoff (1 hour).
const MAX_COOLDOWN_SECS: i64 = 60 * 60;
// Forget an IP's record after this long with no activity (memory hygiene).
const IDLE_TTL_SECS: i64 = 60 * 60;
// Hard cap on tracked IPs; a flood of distinct source IPs is pruned to this.
const MAX_ENTRIES: usize = 50_000;

struct Attempt {
    fails: u32,
    locked_until: i64,
    seen: i64,
}

static ATTEMPTS: LazyLock<Mutex<HashMap<String, Attempt>>> =
    LazyLock::new(|| Mutex::new(HashMap::new()));

fn attempts() -> MutexGuard<'static, HashMap<String, Attempt>> {
    ATTEMPTS.lock().unwrap_or_else(PoisonError::into_inner)
}

/// Seconds left on `ip`'s lockout, or `None` if it may attempt a login now.
pub fn lock_remaining(ip: &str) -> Option<i64> {
    let rem = attempts().get(ip)?.locked_until - now_secs();
    (rem > 0).then_some(rem)
}

/// Counts a login attempt from `ip` before its password is checked, so
/// attempts sent together each spend their own place in the allowance. `Err`
/// carries the seconds left while a lockout runs, and the attempt must not be
/// checked at all. `Ok` carries the lockout this attempt armed (`0` for none),
/// which is the answer when its password turns out wrong; a right one calls
/// [`reset`].
pub fn reserve(ip: &str) -> Result<i64, i64> {
    let mut map = attempts();
    let now = now_secs();
    if map.len() >= MAX_ENTRIES {
        map.retain(|_, a| a.locked_until > now || now - a.seen < IDLE_TTL_SECS);
    }
    let a = map.entry(ip.to_string()).or_insert(Attempt {
        fails: 0,
        locked_until: 0,
        seen: now,
    });
    if a.locked_until > now {
        return Err(a.locked_until - now);
    }
    a.fails += 1;
    a.seen = now;
    if a.fails < MAX_FAILS {
        return Ok(0);
    }
    let over = (a.fails - MAX_FAILS).min(16);
    let secs = BASE_COOLDOWN_SECS
        .saturating_mul(1_i64 << over)
        .min(MAX_COOLDOWN_SECS);
    a.locked_until = now + secs;
    Ok(secs)
}

/// Clear an IP's failure record (called on a successful login).
pub fn reset(ip: &str) {
    attempts().remove(ip);
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn escalating_cooldown_then_reset() {
        let ip = "203.0.113.7-test-escalating";
        reset(ip);
        for _ in 0..MAX_FAILS - 1 {
            assert_eq!(reserve(ip), Ok(0));
        }
        assert_eq!(reserve(ip), Ok(BASE_COOLDOWN_SECS));
        let rem = lock_remaining(ip).expect("should be locked");
        assert!(rem > 0 && rem <= BASE_COOLDOWN_SECS);

        reset(ip);

        assert!(lock_remaining(ip).is_none());
    }

    #[test]
    fn an_attempt_made_while_locked_out_is_refused_and_not_counted() {
        let ip = "203.0.113.9-test-refused";
        reset(ip);
        for _ in 0..MAX_FAILS {
            let _ = reserve(ip);
        }

        let refused = reserve(ip);

        assert!(refused.is_err_and(|secs| secs > 0 && secs <= BASE_COOLDOWN_SECS));
        assert_eq!(attempts()[ip].fails, MAX_FAILS);
        reset(ip);
    }

    #[test]
    fn an_attempt_after_the_lockout_ran_out_doubles_the_next_one() {
        let ip = "203.0.113.10-test-doubling";
        reset(ip);
        for _ in 0..MAX_FAILS {
            let _ = reserve(ip);
        }
        attempts().get_mut(ip).unwrap().locked_until = 0;

        let next = reserve(ip);

        assert_eq!(next, Ok(BASE_COOLDOWN_SECS * 2));
        reset(ip);
    }

    #[test]
    fn a_full_record_forgets_the_addresses_not_seen_for_an_hour() {
        let ip = "203.0.113.11-test-full";
        attempts().extend((0..MAX_ENTRIES).map(|n| {
            let idle = Attempt {
                fails: 1,
                locked_until: 0,
                seen: 0,
            };
            (format!("idle-{n}"), idle)
        }));

        let _ = reserve(ip);

        assert!(attempts().contains_key(ip));
        assert!(!attempts().contains_key("idle-0"));
        reset(ip);
    }

    #[test]
    fn cooldown_is_capped() {
        let ip = "203.0.113.8-test-cap";
        reset(ip);
        let mut last = Ok(0);
        for _ in 0..40 {
            last = reserve(ip);
            attempts().get_mut(ip).unwrap().locked_until = 0;
        }
        assert_eq!(last, Ok(MAX_COOLDOWN_SECS));
        reset(ip);
    }
}
