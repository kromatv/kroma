use axum::http::StatusCode;
use serde_json::{json, Value};

use super::{heard, household, Household, Member};
use crate::api::test_support::{demo_item_id, rate_item};

async fn watched_by(h: &Household, member: &Member) -> Value {
    let film = demo_item_id("Spirited Away");
    rate_item(&h.t.state.db, &film, &[("US", "G")]);
    let room = h.start(&film, &[member]).await;
    h.on_room(&room, ("/join", member), None).await.1
}

async fn part(h: &Household, room: &Value, by: &Member, body: Value) -> (StatusCode, Value) {
    let uri = format!(
        "/api/together/rooms/{}/call",
        room["id"].as_str().unwrap_or_default()
    );
    h.call(("PUT", &uri), by, Some(body)).await
}

fn offer(to: &Member, sdp: &str) -> Value {
    json!({
        "from": "owner-mac",
        "to": { "userId": to.id, "peer": "ana-phone" },
        "signal": { "type": "offer", "sdp": sdp }
    })
}

#[tokio::test]
async fn a_member_s_part_in_the_call_is_in_the_room_everyone_reads() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let talking = json!({ "peer": "ana-phone", "mic": true, "camera": false });

    let (status, after) = part(&h, &room, &ana, talking.clone()).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(after["members"][1]["call"], talking);
    assert_eq!(after["members"][0].get("call"), None);
}

#[tokio::test]
async fn a_kids_session_neither_talks_nor_sets_up_a_call() {
    let h = household();
    let kid = h.kids("Léo");
    let room = watched_by(&h, &kid).await;
    let talking = json!({ "peer": "leo-tab", "mic": true, "camera": false });

    let called = part(&h, &room, &kid, talking).await.0;
    let signalled = h
        .on_room(
            &room,
            ("/call/signals", &kid),
            Some(offer(&h.owner(), "v=0")),
        )
        .await
        .0;
    let spoken = h
        .on_room(
            &room,
            ("/call/speaking", &kid),
            Some(json!({ "speaking": true })),
        )
        .await
        .0;

    assert_eq!([called, signalled, spoken], [StatusCode::FORBIDDEN; 3]);
}

#[tokio::test]
async fn a_setup_message_reaches_the_account_it_names_as_it_was_sent() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let mut seen = h.t.state.events.subscribe();

    let (status, _) = h
        .on_room(
            &room,
            ("/call/signals", &h.owner()),
            Some(offer(&ana, "v=0")),
        )
        .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(
        heard(&mut seen, &ana, "together.signal"),
        [json!({
            "type": "together.signal",
            "roomId": room["id"],
            "from": { "userId": h.t.user_id, "peer": "owner-mac" },
            "to": "ana-phone",
            "signal": { "type": "offer", "sdp": "v=0" }
        })]
    );
}

#[tokio::test]
async fn a_setup_message_to_the_caller_s_own_account_finds_no_one() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;

    let (status, _) = h
        .on_room(&room, ("/call/signals", &ana), Some(offer(&ana, "v=0")))
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_offer_of_thirty_kib_passes_and_one_past_thirty_two_is_refused() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let mut answered = Vec::new();

    for size in [30 * 1024, 33 * 1024] {
        let body = Some(offer(&ana, &"a".repeat(size)));
        answered.push(
            h.on_room(&room, ("/call/signals", &h.owner()), body)
                .await
                .0,
        );
    }

    assert_eq!(answered[0], StatusCode::NO_CONTENT);
    assert!(answered[1].is_client_error(), "{}", answered[1]);
}

#[tokio::test]
async fn who_is_speaking_reaches_the_others_in_the_room() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let mut seen = h.t.state.events.subscribe();

    let body = Some(json!({ "speaking": true }));
    let (status, _) = h.on_room(&room, ("/call/speaking", &h.owner()), body).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(
        heard(&mut seen, &ana, "together.speaking"),
        [json!({
            "type": "together.speaking",
            "roomId": room["id"],
            "userId": h.t.user_id,
            "speaking": true
        })]
    );
}

#[tokio::test]
async fn a_member_finds_cloudflare_s_stun_for_the_call_and_a_kids_session_nothing() {
    let h = household();
    let kid = h.kids("Léo");
    let room = watched_by(&h, &kid).await;
    let uri = format!(
        "/api/together/rooms/{}/call/ice-servers",
        room["id"].as_str().unwrap_or_default()
    );

    let (status, servers) = h.call(("GET", &uri), &h.owner(), None).await;
    let (refused, _) = h.call(("GET", &uri), &kid, None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        servers,
        json!({ "iceServers": [{ "urls": ["stun:stun.cloudflare.com:3478", "stun:stun.cloudflare.com:443"] }] })
    );
    assert_eq!(refused, StatusCode::FORBIDDEN);
}
