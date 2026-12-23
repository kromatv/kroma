//! Integration tests for the nearby-handoff surface (`src/api/handoff.rs`): a
//! signed-out TV announcing itself, a signed-in phone listing it and granting
//! its account, and the refusals that keep the feature to one network. Reach
//! lists a television; the check string off its screen is what grants it.
//!
//! The harness peers from loopback, so `x-forwarded-for` is how a test says
//! "this call came from somewhere else" (`client_ip` trusts the header only
//! behind a loopback peer, which is exactly the local-reverse-proxy case), and
//! `origin` is how it says "this call came from a page rather than a device".

use axum::http::{HeaderMap, StatusCode};
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, raw, test_app, test_app_allowing};
use crate::services::pairing::handoff::{Announce, Announcement, MAX_ANNOUNCES_PER_MINUTE};

mod beacons;
mod checks;
mod house;
mod networks;
mod origins;

const TV_IP: &str = "192.168.1.20";

const PHONE_IP: &str = "192.168.1.50";

const OTHER_SUBNET: &str = "192.168.9.9";

// One household as a server on another network sees it: both devices leave
// through the same NAT, so both arrive wearing that one address.
const HOUSEHOLD: &str = "203.0.113.7";

const OTHER_HOUSEHOLD: &str = "203.0.113.9";

async fn from(
    t: &TestApp,
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<Value>,
    ip: &str,
) -> (StatusCode, Value) {
    let (status, _headers, value) =
        raw(&t.app, method, uri, token, body, &[("x-forwarded-for", ip)]).await;
    (status, value)
}

async fn announce(t: &TestApp, device_id: &str, name: &str, ip: &str) -> Value {
    let body = json!({ "deviceId": device_id, "name": name, "platform": "tvOS" });
    let (status, reply) = from(t, "POST", "/api/handoff/announce", None, Some(body), ip).await;
    assert_eq!(status, StatusCode::OK, "announce refused: {reply}");
    reply
}

async fn listed(t: &TestApp, ip: &str) -> Vec<Value> {
    let (status, list) = from(t, "GET", "/api/handoff/devices", Some(&t.token), None, ip).await;
    assert_eq!(status, StatusCode::OK);
    list.as_array().cloned().unwrap_or_default()
}

fn approval(beacon: &Value) -> Value {
    json!({ "handle": beacon["handle"], "check": beacon["check"] })
}

async fn grant(t: &TestApp, body: Value, ip: &str) -> StatusCode {
    from(
        t,
        "POST",
        "/api/handoff/grant",
        Some(&t.token),
        Some(body),
        ip,
    )
    .await
    .0
}

fn secret(beacon: &Value) -> String {
    beacon["secret"]
        .as_str()
        .expect("a poll secret")
        .to_string()
}

async fn poll(t: &TestApp, beacon: &Value) -> Value {
    // A POST with the secret in the body: a URL is written into every access
    // log the request passes through.
    let (status, body) = t
        .signed_out()
        .post("/api/handoff/poll", json!({ "secret": secret(beacon) }))
        .await;
    assert_eq!(status, StatusCode::OK);
    body
}

async fn poll_status(t: &TestApp, beacon: &Value) -> String {
    poll(t, beacon).await["status"]
        .as_str()
        .unwrap_or_default()
        .to_string()
}

async fn session_count(t: &TestApp) -> usize {
    let (_, list) = t.owner().get("/api/auth/me/sessions").await;
    list.as_array().map(Vec::len).unwrap_or(0)
}

#[tokio::test]
async fn a_phone_signs_a_waiting_tv_in_by_picking_it_and_typing_its_check() {
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    assert_eq!(beacon["check"].as_str().map(str::len), Some(5));
    assert_eq!(
        beacon["confirmRequired"], true,
        "a program sends no origin either"
    );
    assert!(beacon["pollSecs"].as_i64().unwrap_or(0) < beacon["ttlSecs"].as_i64().unwrap_or(0));
    assert_eq!(poll_status(&t, &beacon).await, "pending");

    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 1);
    assert_eq!(list[0]["name"], "Salon");
    assert_eq!(list[0]["platform"], "tvOS");
    assert_eq!(list[0]["check"], "");
    assert_eq!(list[0]["confirmRequired"], true);
    assert!(list[0].get("ip").is_none());

    let status = grant(&t, json!({ "handle": list[0]["handle"] }), PHONE_IP).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let status = grant(
        &t,
        json!({ "handle": list[0]["handle"], "check": beacon["check"] }),
        PHONE_IP,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let granted = poll(&t, &beacon).await;
    assert_eq!(granted["status"], "authorized");
    assert_eq!(granted["user"]["username"], "owner");

    // The TV's new session is an ordinary one: it works, and it is listed with
    // the account's other devices so it can be revoked like any other.
    let tv_token = granted["token"].as_str().expect("a session token");
    let (status, me) = t.signed_in(tv_token).get("/api/auth/me").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(me["user"]["username"], "owner");

    // Collected exactly once: the beacon is gone from both the poll and the list.
    assert_eq!(poll_status(&t, &beacon).await, "expired");
    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 0);
}

#[tokio::test]
async fn a_device_id_that_is_not_a_device_id_is_refused() {
    let t = test_app();
    for bad in ["short", "../../etc/passwd", "tv salon 01"] {
        let body = json!({ "deviceId": bad, "name": "Salon" });
        let (status, _) = from(&t, "POST", "/api/handoff/announce", None, Some(body), TV_IP).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "accepted {bad}");
    }
}

#[tokio::test]
async fn listing_and_granting_need_a_session() {
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;

    let (status, _) = from(&t, "GET", "/api/handoff/devices", None, None, PHONE_IP).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);

    let (status, _) = from(
        &t,
        "POST",
        "/api/handoff/grant",
        None,
        Some(approval(&beacon)),
        PHONE_IP,
    )
    .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn an_address_announcing_far_past_any_television_cadence_is_refused() {
    // The same television re-announcing, so its beacon is replaced rather than
    // added and the per-network share is never what refuses.
    let t = test_app();
    let body = json!({ "deviceId": "tv-salon-01", "name": "Salon", "platform": "tvOS" });
    for attempt in 1..=MAX_ANNOUNCES_PER_MINUTE {
        let (status, _) = from(
            &t,
            "POST",
            "/api/handoff/announce",
            None,
            Some(body.clone()),
            TV_IP,
        )
        .await;
        assert_eq!(status, StatusCode::OK, "refused announce {attempt}");
    }

    let (status, _) = from(&t, "POST", "/api/handoff/announce", None, Some(body), TV_IP).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);

    // And the ceiling is one address's own: the phone next to it still lists the
    // beacon that is up, and another household is untouched.
    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 1);
    announce(&t, "tv-chambre-01", "Chambre", HOUSEHOLD).await;
}

#[tokio::test]
async fn two_waiting_tvs_are_listed_by_name() {
    let t = test_app();
    announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    announce(&t, "tv-chambre-01", "Chambre", TV_IP).await;

    let list = listed(&t, PHONE_IP).await;
    let names: Vec<&str> = list.iter().filter_map(|r| r["name"].as_str()).collect();
    assert_eq!(names, vec!["Chambre", "Salon"]);
}
