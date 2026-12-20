use kroma::host::Audience;
use kroma::serde_json::{json, Value};
use kroma::testing::TestApp;

use crate::invitation::INVITED;
use crate::TogetherModule;

fn ana() -> Value {
    json!({ "userId": "u-1", "name": "Ana" })
}

fn leo() -> Value {
    json!({ "userId": "u-2", "name": "Léo" })
}

fn mia() -> Value {
    json!({ "userId": "u-4", "name": "Mia", "kids": true })
}

fn starting(invite: &[Value]) -> Value {
    json!({ "by": ana(), "itemId": "a1b2c3", "positionMs": 0, "invite": invite })
}

async fn started_with(app: &TestApp, invite: &[Value]) -> String {
    let answer = ask(app, "start", starting(invite)).await;
    answer["Ok"]["id"].as_str().expect("a room id").to_owned()
}

async fn started(app: &TestApp) -> String {
    started_with(app, &[leo()]).await
}

async fn joined_by(app: &TestApp, people: &[Value]) -> String {
    let room_id = started_with(app, people).await;
    for by in people {
        ask(app, "join", json!({ "roomId": room_id, "by": by })).await;
    }
    room_id
}

async fn joined(app: &TestApp) -> String {
    joined_by(app, &[leo()]).await
}

async fn ask(app: &TestApp, method: &str, ask: Value) -> Value {
    app.post(&format!("/_port/together/{method}"), ask)
        .await
        .expect(200)
        .json()
}

fn told_to(app: &TestApp, topic: &str) -> Vec<String> {
    let published = app.host().published().into_iter();
    published
        .filter(|(_, t)| t == topic)
        .filter_map(|(to, _)| to)
        .collect()
}

#[kroma::test]
async fn a_room_starts_playing_for_its_starter_alone() {
    let app = TestApp::new(TogetherModule);

    let room_id = started(&app).await;

    let room = ask(&app, "room", json!({ "roomId": room_id, "userId": "u-1" })).await;
    assert_eq!(room["Ok"]["phase"], "playing");
    assert_eq!(
        room["Ok"]["members"],
        json!([{ "userId": "u-1", "name": "Ana", "state": "loading" }])
    );
}

#[kroma::test]
async fn each_invited_person_is_told_with_join_and_not_now() {
    let app = TestApp::new(TogetherModule);

    let room_id = started(&app).await;

    let (audience, spec) = app.host().notifications().remove(0);
    assert_eq!(audience, Audience::user("u-2"));
    assert_eq!(spec.module_type.as_deref(), Some(INVITED));
    assert_eq!(spec.actor_id.as_deref(), Some("u-1"));
    assert_eq!(spec.link, Some(format!("/together/{room_id}")));
    assert_eq!(
        spec.actions[1].href,
        format!("/api/together/rooms/{room_id}/decline")
    );
}

#[kroma::test]
async fn a_room_does_not_exist_for_someone_neither_in_it_nor_invited() {
    let app = TestApp::new(TogetherModule);
    let room_id = started(&app).await;

    let room = ask(&app, "room", json!({ "roomId": room_id, "userId": "u-9" })).await;

    assert!(room["Err"].is_string());
}

#[kroma::test]
async fn the_rooms_of_someone_invited_hold_the_room_and_a_strangers_none() {
    let app = TestApp::new(TogetherModule);
    let room_id = started(&app).await;

    let invited = ask(&app, "rooms", json!({ "userId": "u-2" })).await;
    let stranger = ask(&app, "rooms", json!({ "userId": "u-9" })).await;

    assert_eq!(invited["Ok"][0]["id"], room_id);
    assert_eq!(stranger, json!({ "Ok": [] }));
}

#[kroma::test]
async fn a_command_is_told_to_every_member() {
    let app = TestApp::new(TogetherModule);
    let room_id = joined(&app).await;
    let pause = json!({ "type": "pause", "seq": 9, "positionMs": 1_000 });
    let before = told_to(&app, "together.room").len();

    let room = ask(
        &app,
        "command",
        json!({ "roomId": room_id, "userId": "u-1", "command": pause }),
    )
    .await;

    assert_eq!(room["Ok"]["phase"], "paused");
    assert_eq!(told_to(&app, "together.room")[before..], ["u-1", "u-2"]);
}

#[kroma::test]
async fn a_reaction_reaches_the_other_members_only() {
    let app = TestApp::new(TogetherModule);
    let room_id = joined(&app).await;

    ask(
        &app,
        "react",
        json!({ "roomId": room_id, "by": leo(), "reaction": "laugh" }),
    )
    .await;

    assert_eq!(told_to(&app, "together.reaction"), ["u-1"]);
}

#[kroma::test]
async fn a_message_reaches_the_other_members_and_is_kept_nowhere() {
    let app = TestApp::new(TogetherModule);
    let room_id = joined(&app).await;
    let text = "Encore cinq minutes ?";

    ask(
        &app,
        "message",
        json!({ "roomId": room_id, "by": ana(), "text": text }),
    )
    .await;

    let bodies: Vec<String> = app
        .ctx()
        .store()
        .all("SELECT body FROM rooms", ())
        .await
        .unwrap();
    assert_eq!(told_to(&app, "together.message"), ["u-2"]);
    assert!(!bodies[0].contains(text));
}

#[kroma::test]
async fn a_message_reaches_no_member_wearing_kids() {
    let app = TestApp::new(TogetherModule);
    let room_id = joined_by(&app, &[leo(), mia()]).await;

    ask(
        &app,
        "message",
        json!({ "roomId": room_id, "by": leo(), "text": "Pop-corn ?" }),
    )
    .await;

    assert_eq!(told_to(&app, "together.message"), ["u-1"]);
}

#[kroma::test]
async fn a_start_of_more_than_eight_people_is_refused() {
    let app = TestApp::new(TogetherModule);
    let invite: Vec<Value> = (10..18)
        .map(|n| json!({ "userId": format!("u-{n}"), "name": "Guest" }))
        .collect();

    let answer = ask(&app, "start", starting(&invite)).await;

    assert!(answer["Err"].is_string());
}

#[kroma::test]
async fn a_room_is_gone_once_its_last_member_leaves() {
    let app = TestApp::new(TogetherModule);
    let room_id = started(&app).await;

    ask(&app, "leave", json!({ "roomId": room_id, "userId": "u-1" })).await;

    let room = ask(&app, "room", json!({ "roomId": room_id, "userId": "u-1" })).await;
    assert!(room["Err"].is_string());
}

mod conformance;
