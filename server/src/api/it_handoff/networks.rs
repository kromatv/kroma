use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;

use super::{
    HOUSEHOLD, OTHER_HOUSEHOLD, OTHER_SUBNET, PHONE_IP, TV_IP, announce, approval, from, grant,
    listed, poll_status, session_count,
};

#[tokio::test]
async fn a_server_on_another_network_still_pairs_a_tv_and_a_phone_in_one_room() {
    // The server is somewhere else entirely (a NAS at home reached over a
    // tunnel, say), so it never sees either device's own address: the TV and
    // the phone both arrive through their household's one public address.
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", HOUSEHOLD).await;

    let list = listed(&t, HOUSEHOLD).await;
    assert_eq!(list.len(), 1);

    let status = grant(
        &t,
        json!({ "handle": list[0]["handle"], "check": beacon["check"] }),
        HOUSEHOLD,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(poll_status(&t, &beacon).await, "authorized");
}

#[tokio::test]
async fn a_phone_that_heard_the_tv_grants_where_the_addresses_alone_would_not() {
    // A home routed across two subnets, or a dual-stack one where the TV came
    // over IPv6 and the phone over IPv4: same room, addresses this server
    // cannot reconcile. Quoting the proof from the TV's DNS-SD record settles
    // it, because a multicast does not leave the link it was sent on.
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    let proof = beacon["proof"].as_str().expect("a link proof").to_string();
    assert_eq!(proof.len(), 32, "hex of 16 bytes");

    let refused = approval(&beacon);
    let status = grant(&t, refused, OTHER_SUBNET).await;
    assert_eq!(status, StatusCode::NOT_FOUND);

    let heard = json!({ "handle": beacon["handle"], "proof": proof, "check": beacon["check"] });
    let status = grant(&t, heard, OTHER_SUBNET).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(poll_status(&t, &beacon).await, "authorized");
}

#[tokio::test]
async fn a_proof_nobody_published_is_refused() {
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;
    let before = session_count(&t).await;

    let invented = json!({ "handle": beacon["handle"], "proof": "0".repeat(32) });
    let status = grant(&t, invented, OTHER_SUBNET).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(poll_status(&t, &beacon).await, "pending");
    assert_eq!(session_count(&t).await, before);
}

#[tokio::test]
async fn a_phone_leaving_through_another_router_is_shown_no_tvs_and_may_not_grant() {
    // Next door, or the same phone with wifi off: a different way onto the
    // internet, so not the same room however close it is.
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", HOUSEHOLD).await;
    let handle = beacon["handle"].clone();

    // Not an error a scanner could read: the same empty list as "nothing waiting".
    let list = listed(&t, OTHER_HOUSEHOLD).await;
    assert_eq!(list.len(), 0);

    let before = session_count(&t).await;
    let status = grant(&t, json!({ "handle": handle }), OTHER_HOUSEHOLD).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(poll_status(&t, &beacon).await, "pending");
    assert_eq!(
        session_count(&t).await,
        before,
        "a refused grant minted a session"
    );
}

#[tokio::test]
async fn a_handle_learned_elsewhere_is_useless_from_another_subnet() {
    let t = test_app();
    let beacon = announce(&t, "tv-salon-01", "Salon", TV_IP).await;

    // Local enough to use the feature, but not on the TV's own link.
    let list = listed(&t, OTHER_SUBNET).await;
    assert_eq!(list.len(), 0);

    let before = session_count(&t).await;
    let status = grant(&t, approval(&beacon), OTHER_SUBNET).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(poll_status(&t, &beacon).await, "pending");
    // The tokens minted for a grant that was then refused are cleaned up.
    assert_eq!(session_count(&t).await, before);
}

#[tokio::test]
async fn a_caller_cannot_claim_a_subnet_by_writing_it_into_the_forwarded_header() {
    // The shape a proxy produces is `what-the-caller-sent, the-peer-it-saw`, so
    // believing the left half is how a stranger claims to be in your house.
    let t = test_app();
    announce(&t, "tv-salon-01", "Salon", TV_IP).await;

    let (status, list) = from(
        &t,
        "GET",
        "/api/handoff/devices",
        Some(&t.token),
        None,
        // Claiming the television's own subnet, from somewhere else entirely.
        "192.168.1.50, 203.0.113.9",
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        list.as_array().map(Vec::len),
        Some(0),
        "the claim was believed"
    );
}

#[tokio::test]
async fn a_network_already_holding_its_share_is_refused_rather_than_thinned() {
    let t = test_app();
    let first = announce(&t, "tv-0000-xxxx", "Salon", TV_IP).await;
    for i in 1..8 {
        announce(&t, &format!("tv-{i:04}-xxxx"), "Flood", TV_IP).await;
    }

    let body = json!({ "deviceId": "tv-late-xxxx", "name": "Late", "platform": "tvOS" });
    let (status, _) = from(&t, "POST", "/api/handoff/announce", None, Some(body), TV_IP).await;
    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);

    // Nobody was pushed out to make room.
    assert_eq!(poll_status(&t, &first).await, "pending");
    let list = listed(&t, PHONE_IP).await;
    assert_eq!(list.len(), 8);
}
