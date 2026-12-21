use axum::http::StatusCode;
use serde_json::{json, Value};

use super::{heard, household, Household, Member};
use crate::api::test_support::{demo_item_id, get, rate_item};

async fn watched_by(h: &Household, member: &Member) -> Value {
    let film = demo_item_id("Spirited Away");
    rate_item(&h.t.state.db, &film, &[("US", "G")]);
    let room = h.start(&film, &[member]).await;
    h.on_room(&room, ("/join", member), None).await.1
}

#[tokio::test]
async fn a_reaction_from_a_kids_session_reaches_the_others_as_it_was_sent() {
    let h = household();
    let kid = h.kids("Léo");
    let room = watched_by(&h, &kid).await;
    let mut seen = h.t.state.events.subscribe();
    let reaction = json!({ "reaction": "laugh" });

    let (status, _) = h.on_room(&room, ("/reactions", &kid), Some(reaction)).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(
        heard(&mut seen, &h.owner(), "together.reaction"),
        [json!({
            "type": "together.reaction",
            "roomId": room["id"],
            "by": { "userId": kid.id, "name": "Léo", "kids": true },
            "reaction": "laugh"
        })]
    );
}

#[tokio::test]
async fn a_kids_session_sends_no_message() {
    let h = household();
    let kid = h.kids("Léo");
    let room = watched_by(&h, &kid).await;

    let (status, _) = h
        .on_room(&room, ("/messages", &kid), Some(json!({ "text": "coucou" })))
        .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_message_reaches_the_others_trimmed_and_stamped() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let mut seen = h.t.state.events.subscribe();
    let text = json!({ "text": "  Encore ?  " });

    let (status, _) = h.on_room(&room, ("/messages", &h.owner()), Some(text)).await;

    let said = heard(&mut seen, &ana, "together.message").remove(0);
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(said["text"], json!("Encore ?"));
    assert_eq!(said["by"]["userId"], json!(h.t.user_id));
    assert!(said["atMs"].is_i64());
}

#[tokio::test]
async fn a_message_of_nothing_or_past_two_hundred_characters_is_refused() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let mut answered = Vec::new();

    for text in ["   ".to_string(), "a".repeat(201)] {
        let body = Some(json!({ "text": text }));
        answered.push(h.on_room(&room, ("/messages", &ana), body).await.0);
    }

    assert_eq!(answered, [StatusCode::BAD_REQUEST; 2]);
}

#[tokio::test]
async fn a_command_answers_the_room_after_it_and_names_whole_milliseconds() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let pause = json!({ "type": "pause", "seq": room["seq"], "positionMs": 754300.4 });

    let (status, after) = h.on_room(&room, ("/commands", &ana), Some(pause)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(after["phase"], json!("paused"));
    assert_eq!(after["anchor"]["positionMs"], json!(754300));
    assert_eq!(after["seq"], json!(room["seq"].as_u64().unwrap() + 1));
}

#[tokio::test]
async fn every_member_hears_the_room_change_and_who_changed_it() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let mut seen = h.t.state.events.subscribe();
    let pause = json!({ "type": "pause", "seq": room["seq"], "positionMs": 1000 });

    let (_, after) = h.on_room(&room, ("/commands", &ana), Some(pause)).await;

    assert_eq!(
        heard(&mut seen, &h.owner(), "together.room"),
        [json!({
            "type": "together.room",
            "room": after,
            "change": { "by": { "userId": ana.id, "name": "ana" }, "kind": "pause" }
        })]
    );
}

#[tokio::test]
async fn declining_settles_the_invitation_and_keeps_the_room_in_sight() {
    let h = household();
    let ana = h.member("ana");
    let room = h.start(&demo_item_id("Islands"), &[&ana]).await;

    let (status, _) = h.on_room(&room, ("/decline", &ana), None).await;

    let (_, rooms) = get(&h.t.app, "/api/together/rooms", Some(&ana.token)).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(h.invitations_of(&ana)[0].resolved_by, Some(ana.id.clone()));
    assert_eq!(rooms[0]["id"], room["id"]);
}

#[tokio::test]
async fn joining_settles_the_joiner_s_invitation() {
    let h = household();
    let ana = h.member("ana");

    watched_by(&h, &ana).await;

    assert_eq!(h.invitations_of(&ana)[0].resolved_by, Some(ana.id.clone()));
}

#[tokio::test]
async fn a_room_ends_once_its_last_member_leaves() {
    let h = household();
    let room = h.start(&demo_item_id("Islands"), &[]).await;

    let (status, _) = h.on_room(&room, ("/leave", &h.owner()), None).await;

    let (after, _) = h.on_room(&room, ("/join", &h.owner()), None).await;
    assert_eq!((status, after), (StatusCode::NO_CONTENT, StatusCode::NOT_FOUND));
}

#[tokio::test]
async fn a_member_reports_their_player_and_may_not_report_catching_up() {
    let h = household();
    let ana = h.member("ana");
    let room = watched_by(&h, &ana).await;
    let mut answered = Vec::new();

    for state in ["stalled", "catchingUp"] {
        let report = Some(json!({ "state": state, "seq": room["seq"] }));
        answered.push(h.on_room(&room, ("/report", &ana), report).await.0);
    }

    assert_eq!(answered[0], StatusCode::NO_CONTENT);
    assert!(answered[1].is_client_error(), "{}", answered[1]);
}
