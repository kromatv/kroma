//! Quick Connect (Plex/Jellyfin-style): a device shows a short code, a signed-in
//! user approves it, and the device polls with its private secret until it gets a
//! session token.
//!
//! The fallback path. It asks a human to carry four digits between two screens,
//! which is what makes it work anywhere (across subnets, over a tunnel, from a
//! phone on cellular) and what makes [`super::handoff`] the nicer road when both
//! devices sit on the same network.

use std::collections::HashMap;
use std::sync::{Arc, Mutex};

use super::grants::{Filed, Granted, Grants, Orphaned, PollState, ScopedInsert};
use super::handoff::network_of;
use crate::model::User;
use crate::services::auth::random_u32;
use time::OffsetDateTime;

pub const CODE_TTL_SECS: i64 = 300;
const CODE_DIGITS: u32 = 4;
// `initiate` is unauthenticated by design, so this bounds the store against a
// flood. It also keeps it sparse against the 10^CODE_DIGITS keyspace, so the
// code-minting loop stays collision-free.
const MAX_PENDING: usize = 256;
const MAX_PER_NETWORK: usize = 16;
// A signed-in user reads the four digits off one screen and types them into
// another: a handful of tries covers a fat-finger, and anything past that is a
// sweep of the 10^4 keyspace. Keyed by the approver, so it only ever throttles
// the account doing the guessing, never a third party.
const MAX_WRONG_PER_USER: u32 = 10;
const WRONG_WINDOW_SECS: i64 = 300;

pub struct QuickConnectInner {
    grants: Grants<String>,
    wrong: Mutex<HashMap<String, WrongStreak>>,
}

struct WrongStreak {
    count: u32,
    first: i64,
}

pub type QuickConnect = Arc<QuickConnectInner>;

pub struct Initiated {
    pub code: String,
    pub secret: String,
    pub expires_in: i64,
}

pub fn new() -> QuickConnect {
    Arc::new(QuickConnectInner {
        grants: Grants::new(CODE_TTL_SECS, MAX_PENDING),
        wrong: Mutex::new(HashMap::new()),
    })
}

impl QuickConnectInner {
    /// Create a pending request for a device at `ip` → a free code + a private
    /// secret, or None while the network `ip` is on already holds its share.
    ///
    /// The store is shared out by network, the way nearby handoff shares its
    /// beacons: a network past its share is refused, so whoever asks most often
    /// cannot hold every place, and a full store makes room by taking the
    /// oldest code of whichever other network holds the most. A device that is
    /// refused shows its error and the human tries again.
    pub fn initiate(&self, ip: &str) -> Option<Initiated> {
        let modulo = 10u32.pow(CODE_DIGITS);
        let mint = || {
            format!(
                "{:0>width$}",
                random_u32() % modulo,
                width = CODE_DIGITS as usize
            )
        };
        let ScopedInsert { filed, .. } = self.grants.replace_scoped(
            |_| false,
            |asked_from: &String| network_of(asked_from),
            MAX_PER_NETWORK,
            ip.to_string(),
            mint,
        );
        let Filed {
            handle: code,
            secret,
        } = filed?;
        Some(Initiated {
            code,
            secret,
            expires_in: CODE_TTL_SECS,
        })
    }

    /// Tokens of codes that lapsed, for the caller to delete.
    pub fn take_orphans(&self) -> Vec<Orphaned> {
        self.grants.take_orphans()
    }

    /// Whether `user_id` may try another code now, i.e. has not burned through
    /// [`MAX_WRONG_PER_USER`] wrong guesses inside the window.
    pub fn may_try(&self, user_id: &str) -> bool {
        let now = OffsetDateTime::now_utc().unix_timestamp();
        let map = self.wrong.lock().unwrap();
        match map.get(user_id) {
            Some(w) if now - w.first < WRONG_WINDOW_SECS => w.count < MAX_WRONG_PER_USER,
            _ => true,
        }
    }

    /// Record a wrong guess by `user_id`, starting or extending its window.
    pub fn record_wrong(&self, user_id: &str) {
        let now = OffsetDateTime::now_utc().unix_timestamp();
        let mut map = self.wrong.lock().unwrap();
        map.retain(|_, w| now - w.first < WRONG_WINDOW_SECS);
        let w = map.entry(user_id.to_string()).or_insert(WrongStreak {
            count: 0,
            first: now,
        });
        if now - w.first >= WRONG_WINDOW_SECS {
            w.count = 0;
            w.first = now;
        }
        w.count += 1;
    }

    /// Approve a code for `user`, attaching a freshly-minted session `token` and
    /// the device's long-lived `access_token`. False if unknown/expired.
    pub fn authorize(&self, code: &str, user: User, token: String, access_token: String) -> bool {
        self.grants.authorize(
            code,
            |_| true,
            Granted {
                token,
                access_token,
                user,
            },
        )
    }

    /// Forget the pending entry whose secret matches, surrendering any tokens it
    /// had already accrued (approved in the gap before the device rotated its
    /// code, so nobody will ever collect them) for the caller to delete.
    pub fn revoke(&self, secret: &str) -> Option<Orphaned> {
        self.grants.forget(secret)
    }

    /// Poll by secret. Once approved, the entry is consumed and its tokens +
    /// user returned.
    pub fn poll(&self, secret: &str) -> PollState {
        self.grants.poll(secret)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::services::pairing::approved;

    const TV: &str = "192.168.1.20";

    fn user() -> User {
        crate::test_support::test_user("u1", vec![])
    }

    #[test]
    fn a_user_is_cut_off_after_too_many_wrong_codes() {
        let qc = new();
        assert!(qc.may_try("u1"));
        for _ in 0..MAX_WRONG_PER_USER {
            assert!(qc.may_try("u1"));
            qc.record_wrong("u1");
        }
        assert!(!qc.may_try("u1"), "the sweep is cut off");
        // A different approver is untouched.
        assert!(qc.may_try("u2"));
    }

    #[test]
    fn a_code_is_four_digits_and_its_secret_is_not() {
        let qc = new();
        let init = qc.initiate(TV).expect("room in the store");
        assert_eq!(init.code.len(), CODE_DIGITS as usize);
        assert!(init.code.chars().all(|c| c.is_ascii_digit()));
        assert_ne!(init.code, init.secret);
        assert_eq!(init.expires_in, CODE_TTL_SECS);
    }

    #[test]
    fn approving_a_code_hands_the_device_its_session() {
        let qc = new();
        let init = qc.initiate(TV).expect("room in the store");
        assert!(matches!(qc.poll(&init.secret), PollState::Pending));
        assert!(qc.authorize(&init.code, user(), "tok".into(), "acc".into()));

        let (token, access_token, user) =
            approved(qc.poll(&init.secret)).expect("the approved session");
        assert_eq!((token.as_str(), access_token.as_str()), ("tok", "acc"));
        assert_eq!(user.id, "u1");
    }

    #[test]
    fn an_unknown_code_is_refused() {
        let qc = new();
        assert!(!qc.authorize("0000", user(), "tok".into(), "acc".into()));
    }

    #[test]
    fn revoke_forgets_a_pending_code() {
        let qc = new();
        let init = qc.initiate(TV).expect("room in the store");
        assert!(qc.revoke(&init.secret).is_none());
        assert!(matches!(qc.poll(&init.secret), PollState::Unknown));
        assert!(qc.revoke("nope").is_none());
    }

    #[test]
    fn revoke_surrenders_the_tokens_of_a_code_approved_too_late() {
        let qc = new();
        let init = qc.initiate(TV).expect("room in the store");
        assert!(qc.authorize(&init.code, user(), "tok".into(), "acc".into()));
        let orphan = qc
            .revoke(&init.secret)
            .expect("approved but never polled for");
        assert_eq!(
            (orphan.token.as_str(), orphan.access_token.as_str()),
            ("tok", "acc")
        );
    }

    #[test]
    fn a_network_past_its_share_is_refused_and_keeps_the_codes_it_holds() {
        let qc = new();
        let first = qc.initiate(TV).expect("the first always fits");
        for _ in 1..MAX_PER_NETWORK {
            qc.initiate(TV);
        }

        let refused = qc.initiate("192.168.1.77");

        assert!(refused.is_none());
        assert!(matches!(qc.poll(&first.secret), PollState::Pending));
    }

    #[test]
    fn a_flood_from_one_network_leaves_room_for_another() {
        let qc = new();
        for _ in 0..MAX_PENDING {
            qc.initiate("10.0.0.5");
        }

        let elsewhere = qc.initiate(TV);

        assert!(elsewhere.is_some());
    }

    #[test]
    fn a_full_store_makes_room_from_the_network_that_holds_the_most() {
        let qc = new();
        let mine = qc.initiate(TV).expect("the first always fits");
        for n in 0..MAX_PENDING - 1 {
            qc.initiate(&format!("203.0.113.{}", n / MAX_PER_NETWORK));
        }

        let newcomer = qc.initiate("198.51.100.4");

        assert!(newcomer.is_some());
        assert_eq!(qc.grants.len(), MAX_PENDING);
        assert!(matches!(qc.poll(&mine.secret), PollState::Pending));
    }
}
