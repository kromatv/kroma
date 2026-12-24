use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, raw, test_app, test_app_allowing};

use super::{PHONE_IP, TV_IP, approval, grant, listed, poll_status, session_count};

// What a packaged Samsung or LG shell presents, byte for byte what a sandboxed
// iframe presents: admitted, and flagged so the grant asks for the check string
// off the television's own screen.
async fn announce_unplaceable(t: &TestApp, device_id: &str, ip: &str) -> Value {
    let body = json!({ "deviceId": device_id, "name": "Salon", "platform": "tizen" });
    let (status, _headers, reply) = raw(
        &t.app,
        "POST",
        "/api/handoff/announce",
        None,
        Some(body),
        &[("x-forwarded-for", ip), ("origin", "null")],
    )
    .await;
    assert_eq!(
        status,
        StatusCode::OK,
        "a packaged shell was refused: {reply}"
    );
    reply
}

#[tokio::test]
async fn a_shell_nobody_can_place_announces_and_the_row_asks_for_its_check() {
    let t = test_app();
    let beacon = announce_unplaceable(&t, "tv-tizen-01", TV_IP).await;
    assert_eq!(beacon["confirmRequired"], true);
    assert_eq!(beacon["check"].as_str().map(str::len), Some(5));

    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list[0]["confirmRequired"], true);
    // The check must be read off the television, so the list never carries it
    // for a row that asks for one: a page that raised the beacon cannot put it
    // in front of the person approving from their phone.
    assert_eq!(list[0]["check"], "");
}

#[tokio::test]
async fn granting_a_beacon_nobody_can_place_takes_the_check_off_the_television() {
    let t = test_app();
    let beacon = announce_unplaceable(&t, "tv-tizen-01", TV_IP).await;
    let checked = |check: &str| json!({ "handle": beacon["handle"], "check": check });
    let before = session_count(&t).await;

    for (body, refusal) in [
        (
            json!({ "handle": beacon["handle"] }),
            StatusCode::BAD_REQUEST,
        ),
        (checked("  "), StatusCode::BAD_REQUEST),
        (checked("WRONG"), StatusCode::FORBIDDEN),
    ] {
        assert_eq!(grant(&t, body, PHONE_IP).await, refusal);
    }
    assert_eq!(poll_status(&t, &beacon).await, "pending");
    assert_eq!(
        session_count(&t).await,
        before,
        "a refused grant left a session behind"
    );

    // As a person types it off a screen across the room.
    let typed = format!("  {}  ", beacon["check"].as_str().unwrap().to_lowercase());
    assert_eq!(
        grant(&t, checked(&typed), PHONE_IP).await,
        StatusCode::NO_CONTENT
    );
    assert_eq!(poll_status(&t, &beacon).await, "authorized");
}

#[tokio::test]
async fn three_wrong_checks_burn_the_beacon_and_leave_nothing_behind() {
    let t = test_app();
    let beacon = announce_unplaceable(&t, "tv-tizen-01", TV_IP).await;
    let wrong = json!({ "handle": beacon["handle"], "check": "WRONG" });
    let before = session_count(&t).await;

    for refusal in [
        StatusCode::FORBIDDEN,
        StatusCode::FORBIDDEN,
        StatusCode::TOO_MANY_REQUESTS,
        StatusCode::NOT_FOUND,
    ] {
        assert_eq!(grant(&t, wrong.clone(), PHONE_IP).await, refusal);
    }

    let right = grant(&t, approval(&beacon), PHONE_IP).await;
    assert_eq!(right, StatusCode::NOT_FOUND);
    assert_eq!(poll_status(&t, &beacon).await, "expired");
    assert!(listed(&t, PHONE_IP).await.is_empty());
    assert_eq!(
        session_count(&t).await,
        before,
        "the refused grants leaked a session"
    );
}

#[tokio::test]
async fn a_shell_at_an_origin_the_operator_named_is_granted_on_a_tap() {
    let t = test_app_allowing(&["null"]);
    let beacon = announce_unplaceable(&t, "tv-salon-01", TV_IP).await;

    let status = grant(&t, json!({ "handle": beacon["handle"] }), PHONE_IP).await;

    assert_eq!(beacon["confirmRequired"], false);
    assert_eq!(status, StatusCode::NO_CONTENT);
}
