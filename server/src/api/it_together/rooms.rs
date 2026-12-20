use axum::http::StatusCode;
use serde_json::{json, Value};

use super::{answering, holding_a_room_on, refusing};
use crate::api::test_support::{demo_item_id, get, hold_at, rate_item, send, test_app};
use crate::model::MaturityLevel;

const ROOM: &str = "/api/together/rooms/r-7";

fn every_route() -> Vec<(&'static str, String)> {
    let at = |rest: &str| format!("{ROOM}{rest}");
    vec![
        ("GET", "/api/together/people?itemId=x".to_string()),
        ("GET", "/api/together/rooms".to_string()),
        ("POST", "/api/together/rooms".to_string()),
        ("GET", ROOM.to_string()),
        ("POST", at("/join")),
        ("POST", at("/invite")),
        ("POST", at("/leave")),
        ("POST", at("/decline")),
        ("POST", at("/commands")),
        ("POST", at("/report")),
        ("POST", at("/reactions")),
        ("POST", at("/messages")),
    ]
}

fn ids(rooms: &Value) -> Vec<&str> {
    rooms
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|room| room["id"].as_str())
        .collect()
}

#[tokio::test]
async fn with_no_module_answering_every_route_is_the_api_s_not_found() {
    let t = test_app();
    let mut answered = Vec::new();

    for (method, uri) in every_route() {
        answered.push(send(&t.app, method, &uri, Some(&t.token), Some(json!({}))).await);
    }

    let codes: Vec<(StatusCode, Value)> = answered
        .into_iter()
        .map(|(status, body)| (status, body["code"].clone()))
        .collect();
    assert_eq!(
        codes,
        vec![(StatusCode::NOT_FOUND, json!("error.moduleDisabled")); 12]
    );
}

#[tokio::test]
async fn a_start_leaves_out_without_a_word_whoever_may_not_see_the_title() {
    let film = demo_item_id("Blade Runner 2049");
    let h = holding_a_room_on(&film);
    rate_item(&h.t.state.db, &film, &[("US", "R")]);
    let (ana, kid) = (h.member("ana"), h.member("kid"));
    hold_at(&h.t.state.db, &kid.id, MaturityLevel::Ten);
    let invite = json!([ana.id, kid.id, "nobody", h.t.user_id]);
    let body = json!({ "itemId": film, "invite": invite });

    let (status, room) = send(
        &h.t.app,
        "POST",
        "/api/together/rooms",
        Some(&h.t.token),
        Some(body),
    )
    .await;

    assert_eq!(status, StatusCode::OK, "{room}");
    assert_eq!(room["itemId"], json!(film));
    let ask = h.ask_of("start");
    assert_eq!(ask["invite"], json!([{ "userId": ana.id, "name": "ana" }]));
    assert_eq!(
        (ask["by"]["userId"].clone(), ask["positionMs"].clone()),
        (json!(h.t.user_id), json!(0))
    );
}

#[tokio::test]
async fn a_start_on_a_title_the_caller_may_not_see_reaches_no_module() {
    let episode = demo_item_id("Islands");
    let h = holding_a_room_on(&episode);
    let bob = h.film_watcher("bob");
    let body = json!({ "itemId": episode, "invite": [] });

    let (status, _) = send(
        &h.t.app,
        "POST",
        "/api/together/rooms",
        Some(&bob.token),
        Some(body),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(h.methods().is_empty());
}

#[tokio::test]
async fn joining_a_room_on_a_title_the_caller_may_not_see_is_refused_before_the_join() {
    let h = holding_a_room_on(&demo_item_id("Islands"));
    let bob = h.film_watcher("bob");

    let (status, _) = send(
        &h.t.app,
        "POST",
        &format!("{ROOM}/join"),
        Some(&bob.token),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(h.methods(), ["room"]);
}

#[tokio::test]
async fn joining_reads_the_room_for_the_caller_then_joins_it_as_the_core_names_them() {
    let h = holding_a_room_on(&demo_item_id("Islands"));
    let ana = h.member("ana");

    let (status, room) = send(
        &h.t.app,
        "POST",
        &format!("{ROOM}/join"),
        Some(&ana.token),
        None,
    )
    .await;

    assert_eq!((status, room["id"].clone()), (StatusCode::OK, json!("r-7")));
    assert_eq!(h.methods(), ["room", "join"]);
    assert_eq!(h.ask_of("room")["userId"], json!(ana.id));
    assert_eq!(
        h.ask_of("join")["by"],
        json!({ "userId": ana.id, "name": "ana" })
    );
}

#[tokio::test]
async fn a_kids_session_joins_wearing_the_kids_experience() {
    let film = demo_item_id("Spirited Away");
    let h = holding_a_room_on(&film);
    rate_item(&h.t.state.db, &film, &[("US", "G")]);
    let kid = h.kids("Mia");

    let (status, _) = send(
        &h.t.app,
        "POST",
        &format!("{ROOM}/join"),
        Some(&kid.token),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        h.ask_of("join")["by"],
        json!({ "userId": kid.id, "name": "Mia", "kids": true })
    );
}

#[tokio::test]
async fn an_invitation_goes_only_to_those_who_may_see_the_room_s_title() {
    let h = holding_a_room_on(&demo_item_id("Islands"));
    let (bob, zoe) = (h.film_watcher("bob"), h.member("zoe"));
    let body = json!({ "userIds": [bob.id, zoe.id] });

    let (status, _) = send(
        &h.t.app,
        "POST",
        &format!("{ROOM}/invite"),
        Some(&h.t.token),
        Some(body),
    )
    .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let ask = h.ask_of("invite");
    assert_eq!(
        (ask["by"].clone(), ask["invite"].clone()),
        (
            json!(h.t.user_id),
            json!([{ "userId": zoe.id, "name": "zoe" }])
        )
    );
}

#[tokio::test]
async fn an_invitation_no_one_may_accept_is_not_sent() {
    let h = holding_a_room_on(&demo_item_id("Islands"));
    let bob = h.film_watcher("bob");
    let body = json!({ "userIds": [bob.id] });

    let (status, _) = send(
        &h.t.app,
        "POST",
        &format!("{ROOM}/invite"),
        Some(&h.t.token),
        Some(body),
    )
    .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(h.methods(), ["room"]);
}

#[tokio::test]
async fn a_room_on_a_title_the_caller_may_no_longer_see_is_hidden() {
    let h = holding_a_room_on(&demo_item_id("Islands"));
    let (ana, bob) = (h.member("ana"), h.film_watcher("bob"));

    let (_, for_ana) = get(&h.t.app, "/api/together/rooms", Some(&ana.token)).await;
    let (_, for_bob) = get(&h.t.app, "/api/together/rooms", Some(&bob.token)).await;
    let (one, _) = get(&h.t.app, ROOM, Some(&bob.token)).await;

    assert_eq!((ids(&for_ana), ids(&for_bob)), (vec!["r-7"], Vec::new()));
    assert_eq!(one, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_start_the_module_refuses_is_a_failed_dependency() {
    let h = refusing();
    let body = json!({ "itemId": demo_item_id("Blade Runner 2049"), "invite": [] });

    let (status, _) = send(
        &h.t.app,
        "POST",
        "/api/together/rooms",
        Some(&h.t.token),
        Some(body),
    )
    .await;

    assert_eq!(status, StatusCode::FAILED_DEPENDENCY);
}

#[tokio::test]
async fn a_start_answered_with_nothing_readable_is_a_failed_dependency() {
    let h = answering(|_, _| json!(null));
    let body = json!({ "itemId": demo_item_id("Blade Runner 2049"), "invite": [] });

    let (status, _) = send(
        &h.t.app,
        "POST",
        "/api/together/rooms",
        Some(&h.t.token),
        Some(body),
    )
    .await;

    assert_eq!(status, StatusCode::FAILED_DEPENDENCY);
}

#[tokio::test]
async fn a_room_the_module_refuses_is_a_room_that_does_not_exist() {
    let h = refusing();

    let (status, body) = get(&h.t.app, ROOM, Some(&h.t.token)).await;

    assert_eq!(
        (status, body["error"].clone()),
        (StatusCode::NOT_FOUND, json!("room not found"))
    );
}

#[tokio::test]
async fn a_path_that_is_not_a_room_id_reaches_no_module() {
    let h = holding_a_room_on(&demo_item_id("Islands"));
    let long = format!("/api/together/rooms/{}", "r".repeat(65));

    let (dotted, _) = get(&h.t.app, "/api/together/rooms/r.7", Some(&h.t.token)).await;
    let (too_long, _) = get(&h.t.app, &long, Some(&h.t.token)).await;

    assert_eq!(
        (dotted, too_long),
        (StatusCode::BAD_REQUEST, StatusCode::BAD_REQUEST)
    );
    assert!(h.methods().is_empty());
}
