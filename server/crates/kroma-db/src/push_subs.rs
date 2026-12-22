//! Push endpoint persistence: one row per device a user has opted in on.
//!
//! A subscription is identified by `(transport, endpoint)`, not by user: a
//! browser re-subscribing hands back the same endpoint, and the same laptop may
//! be signed into a different account than last time. Upsert therefore moves an
//! endpoint to its current owner rather than duplicating it.
//!
//! Dead endpoints are pruned rather than retried forever a push service
//! rate-limits a sender that keeps posting to a 410.

use rusqlite::OptionalExtension;

use super::{params, Connection, Pool, Result, Row};
use kroma_domain::PushTransport;

/// Consecutive failures after which an endpoint is dropped. Transient outages
/// (a service blip, a laptop offline) recover well inside this; a genuinely
/// dead endpoint reaches it and stops costing us requests.
pub const MAX_FAILURES: i64 = 8;

const SUB_COLS: &str = "id, user_id, transport, endpoint, p256dh, auth, device, seal_key";
const KEPT_PER_USER: i64 = 20;

/// One device's push endpoint.
#[derive(Debug, Clone)]
pub struct PushSubscription {
    pub id: String,
    pub user_id: String,
    pub transport: PushTransport,
    pub endpoint: String,
    // Web Push only: the subscriber's public key and auth secret (base64url).
    pub p256dh: Option<String>,
    pub auth: Option<String>,
    pub device: Option<String>,
    // What this device agreed to have its pushes sealed with, as
    // `kroma_seal::SealKey::to_stored` writes it. `None` for an older app.
    pub seal_key: Option<String>,
}

fn row_to_sub(r: &Row) -> rusqlite::Result<PushSubscription> {
    let transport: String = r.get(2)?;
    Ok(PushSubscription {
        id: r.get(0)?,
        user_id: r.get(1)?,
        // A row written by a newer build could name a transport this binary does
        // not know; treat it as Web Push rather than dropping the device from
        // the user's own "your devices" list.
        transport: PushTransport::parse(&transport).unwrap_or(PushTransport::WebPush),
        endpoint: r.get(3)?,
        p256dh: r.get(4)?,
        auth: r.get(5)?,
        device: r.get(6)?,
        seal_key: r.get(7)?,
    })
}

/// A subscription to store.
pub struct NewSubscription {
    pub id: String,
    pub user_id: String,
    pub transport: PushTransport,
    pub endpoint: String,
    pub p256dh: Option<String>,
    pub auth: Option<String>,
    pub device: Option<String>,
    pub seal_key: Option<String>,
}

/// Register (or re-register) an endpoint.
///
/// Conflicts on `(transport, endpoint)` reassign it to the calling user and
/// reset the failure count: the browser just proved the endpoint is alive. A
/// user keeps 20 endpoints: a new one past that replaces the one heard from
/// least recently.
pub fn upsert_subscription(pool: &Pool, sub: &NewSubscription, now_ms: i64) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    tx.execute(
        "INSERT INTO push_subscriptions \
         (id, user_id, transport, endpoint, p256dh, auth, device, failures, created_at, last_ok_at, \
          seal_key) \
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, 0, ?8, NULL, ?9) \
         ON CONFLICT(transport, endpoint) DO UPDATE SET \
           user_id = ?2, p256dh = ?5, auth = ?6, device = ?7, failures = 0, \
           seal_key = ?9",
        params![
            sub.id,
            sub.user_id,
            sub.transport.as_str(),
            sub.endpoint,
            sub.p256dh,
            sub.auth,
            sub.device,
            now_ms,
            sub.seal_key
        ],
    )?;
    keep_newest(&tx, sub)?;
    tx.commit()?;
    Ok(())
}

fn keep_newest(conn: &Connection, sub: &NewSubscription) -> Result<()> {
    conn.execute(
        "DELETE FROM push_subscriptions WHERE user_id = ?1 AND id NOT IN ( \
           SELECT id FROM push_subscriptions WHERE user_id = ?1 \
           ORDER BY (transport = ?2 AND endpoint = ?3) DESC, \
                    COALESCE(last_ok_at, created_at) DESC \
           LIMIT ?4)",
        params![
            sub.user_id,
            sub.transport.as_str(),
            sub.endpoint,
            KEPT_PER_USER
        ],
    )?;
    Ok(())
}

/// Every endpoint a user has opted in on.
pub fn subscriptions_for_user(
    conn: &Connection,
    user_id: &str,
) -> rusqlite::Result<Vec<PushSubscription>> {
    let sql = format!("SELECT {SUB_COLS} FROM push_subscriptions WHERE user_id = ?1");
    let mut stmt = conn.prepare(&sql)?;
    let rows = stmt.query_map(params![user_id], row_to_sub)?;
    rows.collect()
}

/// Whether this user has any push endpoint at all (drives the settings toggle).
pub fn has_subscription(conn: &Connection, user_id: &str) -> rusqlite::Result<bool> {
    let n: i64 = conn.query_row(
        "SELECT COUNT(*) FROM push_subscriptions WHERE user_id = ?1",
        params![user_id],
        |r| r.get(0),
    )?;
    Ok(n > 0)
}

/// Look one up by its endpoint (the browser knows only that).
pub fn find_by_endpoint(
    conn: &Connection,
    endpoint: &str,
) -> rusqlite::Result<Option<PushSubscription>> {
    let sql = format!("SELECT {SUB_COLS} FROM push_subscriptions WHERE endpoint = ?1");
    conn.query_row(&sql, params![endpoint], row_to_sub)
        .optional()
}

/// An endpoint and the account that says it is theirs.
#[derive(Debug, Clone, Copy)]
pub struct OwnedEndpoint<'a> {
    pub user_id: &'a str,
    pub endpoint: &'a str,
}

const SET_SEAL_KEY: &str = "UPDATE push_subscriptions SET seal_key = ?3 \
     WHERE user_id = ?1 AND endpoint = ?2 AND transport IN ('webpush', 'relay')";

/// Replace what a browser or a phone has its pushes sealed with, or clear it.
/// Scoped to the owner, like [`delete_subscription`]; false when the account has
/// no such endpoint that seals.
pub fn set_seal_key(pool: &Pool, of: OwnedEndpoint, seal_key: Option<&str>) -> Result<bool> {
    Ok(pool.execute(SET_SEAL_KEY, params![of.user_id, of.endpoint, seal_key])? > 0)
}

const DELETE_SUBSCRIPTION: &str =
    "DELETE FROM push_subscriptions WHERE user_id = ?1 AND endpoint = ?2";

/// Unsubscribe one endpoint, scoped to its owner so a known endpoint string
/// can't be used to silence someone else's device.
pub fn delete_subscription(pool: &Pool, user_id: &str, endpoint: &str) -> Result<bool> {
    Ok(pool.execute(DELETE_SUBSCRIPTION, params![user_id, endpoint])? > 0)
}

/// Drop an endpoint outright the push service said it is gone.
pub fn drop_subscription(pool: &Pool, id: &str) -> Result<()> {
    pool.write("DELETE FROM push_subscriptions WHERE id = ?1", params![id])
}

const RECORD_SUCCESS: &str =
    "UPDATE push_subscriptions SET failures = 0, last_ok_at = ?2 WHERE id = ?1";

/// A delivery succeeded: clear the failure streak.
pub fn record_success(pool: &Pool, id: &str, now_ms: i64) -> Result<()> {
    pool.write(RECORD_SUCCESS, params![id, now_ms])
}

/// A delivery failed. Returns true once the endpoint has failed
/// [`MAX_FAILURES`] times in a row and should be dropped.
pub fn record_failure(pool: &Pool, id: &str) -> Result<bool> {
    let conn = pool.get()?;
    conn.execute(
        "UPDATE push_subscriptions SET failures = failures + 1 WHERE id = ?1",
        params![id],
    )?;
    let failures: i64 = conn
        .query_row(
            "SELECT failures FROM push_subscriptions WHERE id = ?1",
            params![id],
            |r| r.get(0),
        )
        .optional()?
        .unwrap_or(0);
    Ok(failures >= MAX_FAILURES)
}

#[cfg(test)]
mod tests {

    use super::*;
    use crate::testing::TempPool;

    fn pool() -> (TempPool, String, String) {
        let p = crate::testing::temp_pool("push");
        let a = crate::create_user(&p, "a@test.dev", "A", "h", &[])
            .unwrap()
            .id;
        let b = crate::create_user(&p, "b@test.dev", "B", "h", &[])
            .unwrap()
            .id;
        (p, a, b)
    }

    fn sub(id: &str, user: &str, endpoint: &str) -> NewSubscription {
        NewSubscription {
            id: id.into(),
            user_id: user.into(),
            transport: PushTransport::WebPush,
            endpoint: endpoint.into(),
            p256dh: Some("BCVxsr7N".into()),
            auth: Some("BTBZMqHH".into()),
            device: Some("Firefox on Mac".into()),
            seal_key: None,
        }
    }

    fn endpoints_of(p: &Pool, user: &str) -> Vec<String> {
        let conn = p.get().unwrap();
        subscriptions_for_user(&conn, user)
            .unwrap()
            .into_iter()
            .map(|s| s.endpoint)
            .collect()
    }

    #[test]
    fn a_new_endpoint_past_the_limit_replaces_the_one_heard_from_least_recently() {
        let (p, a, b) = pool();
        for n in 0..KEPT_PER_USER {
            let endpoint = format!("https://push.example/{n}");
            upsert_subscription(&p, &sub(&format!("s{n}"), &a, &endpoint), 1_000 + n).unwrap();
        }
        upsert_subscription(&p, &sub("other", &b, "https://push.example/b"), 1_000).unwrap();

        upsert_subscription(&p, &sub("new", &a, "https://push.example/new"), 9_000).unwrap();

        let kept = endpoints_of(&p, &a);
        assert_eq!(kept.len(), 20);
        assert!(kept.contains(&"https://push.example/new".to_string()));
        assert!(!kept.contains(&"https://push.example/0".to_string()));
        assert_eq!(endpoints_of(&p, &b).len(), 1);
    }

    #[test]
    fn an_endpoint_moved_to_a_full_account_is_kept() {
        let (p, a, b) = pool();
        upsert_subscription(&p, &sub("moved", &b, "https://push.example/moved"), 1).unwrap();
        for n in 0..KEPT_PER_USER {
            let endpoint = format!("https://push.example/{n}");
            upsert_subscription(&p, &sub(&format!("s{n}"), &a, &endpoint), 1_000 + n).unwrap();
        }

        upsert_subscription(&p, &sub("again", &a, "https://push.example/moved"), 9_000).unwrap();

        let kept = endpoints_of(&p, &a);
        assert_eq!(kept.len(), 20);
        assert!(kept.contains(&"https://push.example/moved".to_string()));
    }

    #[test]
    fn upsert_stores_and_reads_back_the_keys() {
        let (p, a, _) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        let conn = p.get().unwrap();
        let list = subscriptions_for_user(&conn, &a).unwrap();
        assert_eq!(list.len(), 1);
        assert_eq!(list[0].endpoint, "https://push.example/1");
        assert_eq!(list[0].p256dh.as_deref(), Some("BCVxsr7N"));
        assert_eq!(list[0].transport, PushTransport::WebPush);
        assert!(has_subscription(&conn, &a).unwrap());
    }

    #[test]
    fn re_subscribing_the_same_endpoint_updates_rather_than_duplicates() {
        let (p, a, _) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        let mut again = sub("s2", &a, "https://push.example/1");
        again.p256dh = Some("ROTATED".into());
        upsert_subscription(&p, &again, 2_000).unwrap();

        let conn = p.get().unwrap();
        let list = subscriptions_for_user(&conn, &a).unwrap();
        assert_eq!(list.len(), 1, "one endpoint, one row");
        assert_eq!(list[0].p256dh.as_deref(), Some("ROTATED"));
    }

    #[test]
    fn subscribing_again_replaces_the_seal_or_drops_it() {
        let (p, a, _) = pool();
        let sealed = |key: Option<&str>| NewSubscription {
            seal_key: key.map(Into::into),
            ..sub("s1", &a, "https://push.example/1")
        };
        let kept = || {
            let conn = p.get().unwrap();
            subscriptions_for_user(&conn, &a).unwrap()[0].seal_key.clone()
        };

        upsert_subscription(&p, &sealed(Some("first")), 1_000).unwrap();
        assert_eq!(kept().as_deref(), Some("first"));

        upsert_subscription(&p, &sealed(Some("second")), 2_000).unwrap();
        assert_eq!(kept().as_deref(), Some("second"));

        upsert_subscription(&p, &sealed(None), 3_000).unwrap();
        assert_eq!(kept(), None);
    }

    #[test]
    fn a_seal_is_only_ever_set_on_ones_own_browser_or_phone() {
        let (p, a, b) = pool();
        let raw_token = NewSubscription {
            transport: PushTransport::Apns,
            ..sub("s2", &a, "APNS-TOKEN")
        };
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        upsert_subscription(&p, &raw_token, 1_000).unwrap();
        let seal = |user_id: &str, endpoint| {
            set_seal_key(&p, OwnedEndpoint { user_id, endpoint }, Some("key")).unwrap()
        };

        assert!(seal(&a, "https://push.example/1"));
        assert!(!seal(&b, "https://push.example/1"));
        assert!(!seal(&a, "APNS-TOKEN"));

        let conn = p.get().unwrap();
        let kept = |endpoint| find_by_endpoint(&conn, endpoint).unwrap().unwrap().seal_key;
        assert_eq!(kept("https://push.example/1").as_deref(), Some("key"));
        assert_eq!(kept("APNS-TOKEN"), None);
    }

    #[test]
    fn an_endpoint_moves_to_whoever_last_subscribed_it() {
        // The same browser, now signed into a different account. Leaving it on
        // the old account would push one user's notifications to another's screen.
        let (p, a, b) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        upsert_subscription(&p, &sub("s2", &b, "https://push.example/1"), 2_000).unwrap();

        let conn = p.get().unwrap();
        assert!(subscriptions_for_user(&conn, &a).unwrap().is_empty());
        assert_eq!(subscriptions_for_user(&conn, &b).unwrap().len(), 1);
    }

    #[test]
    fn delete_is_scoped_to_the_owner() {
        let (p, a, b) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        assert!(!delete_subscription(&p, &b, "https://push.example/1").unwrap());
        assert!(delete_subscription(&p, &a, "https://push.example/1").unwrap());
        let conn = p.get().unwrap();
        assert!(!has_subscription(&conn, &a).unwrap());
    }

    #[test]
    fn failures_accumulate_until_the_endpoint_is_declared_dead() {
        let (p, a, _) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        for i in 1..MAX_FAILURES {
            assert!(
                !record_failure(&p, "s1").unwrap(),
                "still alive after {i} failures"
            );
        }
        assert!(
            record_failure(&p, "s1").unwrap(),
            "dead on the {MAX_FAILURES}th"
        );
    }

    #[test]
    fn a_success_clears_the_failure_streak() {
        let (p, a, _) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        for _ in 0..(MAX_FAILURES - 1) {
            record_failure(&p, "s1").unwrap();
        }
        record_success(&p, "s1", 5_000).unwrap();
        // A laptop that was merely offline must not be one failure from eviction.
        assert!(!record_failure(&p, "s1").unwrap());
    }

    #[test]
    fn re_subscribing_also_clears_the_failure_streak() {
        let (p, a, _) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        for _ in 0..(MAX_FAILURES - 1) {
            record_failure(&p, "s1").unwrap();
        }
        // The browser just proved the endpoint works by handing it to us again.
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 2_000).unwrap();
        assert!(!record_failure(&p, "s1").unwrap());
    }

    #[test]
    fn dropping_and_finding_by_endpoint() {
        let (p, a, _) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        let conn = p.get().unwrap();
        assert!(find_by_endpoint(&conn, "https://push.example/1")
            .unwrap()
            .is_some());
        assert!(find_by_endpoint(&conn, "https://push.example/nope")
            .unwrap()
            .is_none());
        drop(conn);
        drop_subscription(&p, "s1").unwrap();
        let conn = p.get().unwrap();
        assert!(find_by_endpoint(&conn, "https://push.example/1")
            .unwrap()
            .is_none());
    }

    #[test]
    fn deleting_a_user_takes_their_endpoints_with_them() {
        let (p, a, _) = pool();
        upsert_subscription(&p, &sub("s1", &a, "https://push.example/1"), 1_000).unwrap();
        let conn = p.get().unwrap();
        conn.execute("DELETE FROM users WHERE id = ?1", params![a])
            .unwrap();
        assert!(!has_subscription(&conn, &a).unwrap());
    }

    #[test]
    fn a_missing_endpoint_table_errors_rather_than_reporting_nobody_subscribed() {
        let (p, a, _) = pool();
        let conn = p.get().unwrap();
        conn.execute_batch("DROP TABLE push_subscriptions").unwrap();

        assert!(has_subscription(&conn, &a).is_err());
    }
}
