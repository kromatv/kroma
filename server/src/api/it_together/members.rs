use axum::http::StatusCode;
use serde_json::{json, Value};

use super::{holding_a_room_on, Household};
use crate::api::test_support::{demo_item_id, send};

const ROOM: &str = "/api/together/rooms/r-7";

fn household() -> Household {
    holding_a_room_on(&demo_item_id("Big Buck Bunny"))
}

async fn post(
    h: &Household,
    (route, token): (&str, &str),
    body: Option<Value>,
) -> (StatusCode, Value) {
    send(
        &h.t.app,
        "POST",
        &format!("{ROOM}/{route}"),
        Some(token),
        body,
    )
    .await
}

#[tokio::test]
async fn a_kids_session_sends_a_reaction() {
    let h = household();
    let kid = h.kids("Léo");

    let (status, _) = post(
        &h,
        ("reactions", &kid.token),
        Some(json!({ "reaction": "laugh" })),
    )
    .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let ask = h.ask_of("react");
    assert_eq!(
        ask,
        json!({
            "roomId": "r-7",
            "by": { "userId": kid.id, "name": "Léo", "kids": true },
            "reaction": "laugh"
        })
    );
}

#[tokio::test]
async fn a_kids_session_sends_no_message() {
    let h = household();
    let kid = h.kids("Léo");

    let (status, _) = post(
        &h,
        ("messages", &kid.token),
        Some(json!({ "text": "coucou" })),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(h.methods().is_empty());
}

#[tokio::test]
async fn a_message_is_sent_trimmed() {
    let h = household();
    let token = h.t.token.clone();

    let (status, _) = post(
        &h,
        ("messages", &token),
        Some(json!({ "text": "  Encore ?  " })),
    )
    .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(h.ask_of("message")["text"], json!("Encore ?"));
}

#[tokio::test]
async fn a_message_of_nothing_or_past_two_hundred_characters_is_refused() {
    let h = household();
    let token = h.t.token.clone();
    let mut answered = Vec::new();

    for text in ["   ".to_string(), "a".repeat(201)] {
        answered.push(
            post(&h, ("messages", &token), Some(json!({ "text": text })))
                .await
                .0,
        );
    }

    assert_eq!(answered, [StatusCode::BAD_REQUEST; 2]);
    assert!(h.methods().is_empty());
}

#[tokio::test]
async fn a_command_answers_the_room_after_it_and_names_whole_milliseconds() {
    let h = household();
    let token = h.t.token.clone();
    let pause = json!({ "type": "pause", "seq": 4, "positionMs": 754300.4 });

    let (status, room) = post(&h, ("commands", &token), Some(pause)).await;

    assert_eq!((status, room["seq"].clone()), (StatusCode::OK, json!(3)));
    let sent = json!({ "type": "pause", "seq": 4, "positionMs": 754300 });
    assert_eq!(
        h.ask_of("command"),
        json!({ "roomId": "r-7", "userId": h.t.user_id, "command": sent })
    );
}

#[tokio::test]
async fn leaving_declining_and_reporting_are_forwarded_for_the_caller() {
    let h = household();
    let ana = h.member("ana");
    let report = json!({ "state": "stalled", "seq": 3 });

    let leave = post(&h, ("leave", &ana.token), None).await.0;
    let decline = post(&h, ("decline", &ana.token), None).await.0;
    let reported = post(&h, ("report", &ana.token), Some(report)).await.0;

    assert_eq!([leave, decline, reported], [StatusCode::NO_CONTENT; 3]);
    assert_eq!(h.methods(), ["leave", "decline", "report"]);
    assert_eq!(
        h.ask_of("decline"),
        json!({ "roomId": "r-7", "userId": ana.id })
    );
    assert_eq!(
        h.ask_of("report"),
        json!({ "roomId": "r-7", "userId": ana.id, "state": "stalled", "seq": 3 })
    );
}

#[tokio::test]
async fn a_player_may_not_report_itself_catching_up() {
    let h = household();
    let token = h.t.token.clone();
    let report = json!({ "state": "catchingUp", "seq": 3 });

    let (status, _) = post(&h, ("report", &token), Some(report)).await;

    assert!(status.is_client_error(), "{status}");
    assert!(h.methods().is_empty());
}
