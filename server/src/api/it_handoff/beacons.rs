use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{TestApp, test_app};
use crate::services::pairing::handoff::{Announce, Announcement};

use super::{
    PHONE_IP, TV_IP, announce, approval, from, grant, listed, poll_status, secret, session_count,
};

#[tokio::test]
async fn a_beacon_already_granted_is_neither_listed_nor_grantable_again() {
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    let approved = approval(&beacon);

    assert_eq!(
        grant(&t, approved.clone(), PHONE_IP).await,
        StatusCode::NO_CONTENT
    );
    assert!(listed(&t, PHONE_IP).await.is_empty());

    let before = session_count(&t).await;
    assert_eq!(grant(&t, approved, PHONE_IP).await, StatusCode::NOT_FOUND);
    assert_eq!(
        session_count(&t).await,
        before,
        "a refused second grant minted a session"
    );
    assert_eq!(poll_status(&t, &beacon).await, "authorized");
}

// Fills the store to its global bound through the service instead of the API,
// so that nothing drains what the last announce crowds out. That last one finds
// every network holding its full share, and the slot it takes is the
// least-recently-seen beacon of the fullest: the very first one announced.
fn crowd_the_store_out(t: &TestApp) {
    let fill = |device_id: String, ip: String| {
        let (announcement, _) = t.state.handoff.announce(Announce {
            device_id,
            name: "Flood".into(),
            platform: "tvOS".into(),
            ip,
            confirm_required: false,
        });
        assert!(
            matches!(announcement, Announcement::Ok(_)),
            "the store had room"
        );
    };
    for tv in 1..8 {
        fill(format!("tv-000{tv}-xxxx"), format!("192.168.1.{}", 20 + tv));
    }
    for network in 1..32 {
        for tv in 0..8 {
            fill(
                format!("tv-{network:02}{tv:02}-xxxx"),
                format!("203.0.113.{network}"),
            );
        }
    }
    fill("tv-last-xxxx".into(), "198.51.100.1".into());
}

#[tokio::test]
async fn the_rows_of_a_beacon_that_left_uncollected_go_with_the_next_listing() {
    // A beacon granted and never polled for holds a session and a 90-day access
    // token that nothing else in the server deletes. The store surrenders them
    // whenever it is next touched, and every route touches it: here the only
    // request after the beacon goes is a phone asking what is nearby.
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    let status = grant(&t, approval(&beacon), PHONE_IP).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let granted = session_count(&t).await;

    crowd_the_store_out(&t);
    assert_eq!(
        session_count(&t).await,
        granted,
        "nothing has touched the store yet"
    );

    listed(&t, PHONE_IP).await;
    assert_eq!(
        session_count(&t).await,
        granted - 1,
        "the tokens outlived their beacon"
    );
}

#[tokio::test]
async fn granting_a_handle_that_never_existed_is_refused() {
    let t = test_app();
    let before = session_count(&t).await;
    let status = grant(&t, json!({ "handle": "deadbeef" }), PHONE_IP).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(session_count(&t).await, before);
}

#[tokio::test]
async fn a_beacon_lives_while_the_tv_polls_and_ends_when_it_leaves() {
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;

    // Polling is the liveness signal: still pending, still listed.
    assert_eq!(poll_status(&t, &beacon).await, "pending");
    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 1);

    let body = json!({ "secret": secret(&beacon) });
    let (status, _) = t.signed_out().post("/api/handoff/leave", body).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(poll_status(&t, &beacon).await, "expired");

    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 0);
}

#[tokio::test]
async fn a_tv_re_announcing_replaces_its_own_row_rather_than_adding_one() {
    let t = test_app();
    let first = announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    let body = json!({
        "deviceId": "tv-salon-01",
        "name": "Salon",
        "platform": "tvOS",
        "prevSecret": secret(&first),
    });
    let (status, second) = from(&t, "POST", "/api/handoff/announce", None, Some(body), TV_IP).await;
    assert_eq!(status, StatusCode::OK);
    assert_ne!(second["handle"], first["handle"]);

    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 1);
    assert_eq!(poll_status(&t, &first).await, "expired");
}

#[tokio::test]
async fn an_unknown_secret_polls_expired() {
    let t = test_app();
    let (status, body) = t
        .signed_out()
        .post("/api/handoff/poll", json!({ "secret": "nope" }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["status"], "expired");
    // Leaving with a secret nobody holds is a no-op, not an error.
    let (status, _) = t
        .signed_out()
        .post("/api/handoff/leave", json!({ "secret": "nope" }))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
}

// The session is minted BEFORE the beacon is handed over, so the one failure
// that branch exists for has to leave the beacon standing: a television that is
// still waiting is recoverable, and one consumed against a session that was
// never created is a set that has to be restarted.
//
// Forced the only way a test can force it, by taking the table the mint writes
// into out from under the handler.
#[tokio::test]
async fn a_grant_that_cannot_mint_a_session_refuses_and_leaves_the_beacon_waiting() {
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;

    t.sql("DROP TABLE access_tokens");

    let status = grant(&t, approval(&beacon), PHONE_IP).await;
    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);

    // Still waiting, and still its own beacon: nothing was spent on the attempt.
    assert_eq!(poll_status(&t, &beacon).await, "pending");
}
