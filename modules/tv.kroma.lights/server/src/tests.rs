use kroma::prelude::*;
use kroma::testing::{FakeUpstream, Received, TestApp};
use serde_json::{Value, json};

use crate::relay::{self, Destinations, Message};
use crate::viewing::{self, Viewing};
use crate::{LightsModule, devices};

mod automation;
mod fake_bridge;
mod hue_bridge;
mod hue_rules;
mod hue_television;
mod mqtt;

fn admin() -> User {
    User::fixture().with(Permission::SettingsManage)
}

fn ben() -> User {
    User::fixture().named("ben")
}

fn viewing(topic: &str, device: Option<&str>) -> Viewing {
    viewing_of("ana", topic, device)
}

fn viewing_of(account: &str, topic: &str, device: Option<&str>) -> Viewing {
    serde_json::from_value(json!({
        "type": topic,
        "sessionId": "s1",
        "userId": account,
        "device": { "id": device, "name": "Salon TV" },
        "itemId": "m1",
        "kind": "movie",
        "positionMs": 0,
        "durationMs": 6_000_000,
        "home": true
    }))
    .unwrap()
}

fn hook() -> FakeUpstream {
    FakeUpstream::new().post("/hook", |_: &Received| json!({}))
}

fn both(home_assistant: &FakeUpstream, other: &FakeUpstream) -> Destinations {
    Destinations {
        home_assistant_url: Some(format!("{}/hook", home_assistant.url())),
        webhook_url: Some(format!("{}/hook", other.url())),
        send_title: false,
        server_network: true,
        ..Destinations::default()
    }
}

#[kroma::test]
async fn a_device_heard_playing_is_listed_for_its_account_and_keeps_the_room_it_gets() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let salon = viewing("viewing.started", Some("d1")).device;
    devices::remember(&app.ctx(), "ana", &salon).await.unwrap();

    app.put("/devices/room", json!({ "id": "d1", "room": " Salon " }))
        .await
        .expect(204);
    let listed: Value = app.get("/devices").await.json();
    let room = devices::remember(&app.ctx(), "ana", &salon).await.unwrap();

    assert_eq!(listed[0]["id"], "d1");
    assert_eq!(listed[0]["name"], "Salon TV");
    assert_eq!(listed[0]["room"], "Salon");
    assert_eq!(room.as_deref(), Some("Salon"));
}

#[kroma::test]
async fn another_accounts_television_is_neither_listed_nor_given_a_room() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let bedroom = viewing_of("ben", "viewing.started", Some("d2")).device;
    devices::remember(&app.ctx(), "ben", &bedroom).await.unwrap();

    let listed: Value = app.get("/devices").await.json();
    let placed = app
        .put("/devices/room", json!({ "id": "d2", "room": "Salon" }))
        .await;
    let theirs: Value = app.signed_in(ben()).get("/devices").await.json();

    assert_eq!(listed, json!([]));
    placed.expect(404);
    assert_eq!(theirs[0]["room"], Value::Null);
}

#[kroma::test]
async fn a_room_left_blank_is_cleared_and_an_unknown_device_is_not_found() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let salon = viewing("viewing.started", Some("d1")).device;
    devices::remember(&app.ctx(), "ana", &salon).await.unwrap();
    app.put("/devices/room", json!({ "id": "d1", "room": "Salon" }))
        .await
        .expect(204);

    app.put("/devices/room", json!({ "id": "d1", "room": "  " }))
        .await
        .expect(204);
    let unknown = app
        .put("/devices/room", json!({ "id": "d9", "room": "Salon" }))
        .await;
    let listed: Value = app.get("/devices").await.json();

    assert_eq!(listed[0]["room"], Value::Null);
    unknown.expect(404);
}

#[kroma::test]
async fn a_device_the_server_cannot_name_is_not_remembered() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());

    let room = devices::remember(&app.ctx(), "ana", &viewing("viewing.started", None).device).await;
    let listed: Value = app.get("/devices").await.json();

    assert_eq!(room.unwrap(), None);
    assert_eq!(listed, json!([]));
}

#[kroma::test]
async fn a_viewing_is_posted_to_every_webhook_set_with_its_room_and_no_title() {
    let (home_assistant, other) = (hook(), hook());
    let paused = viewing("viewing.paused", Some("d1"));

    let deliveries = relay::post(
        &both(&home_assistant, &other),
        &Message::of(&paused, Some("Salon".into()), None),
    )
    .await;
    let sent: Value = home_assistant.requests()[0].json();

    assert_eq!(
        sent,
        json!({
            "event": "paused",
            "device": { "id": "d1", "name": "Salon TV" },
            "room": "Salon",
            "kind": "movie",
            "home": true
        })
    );
    assert_eq!(other.requests()[0].json::<Value>(), sent);
    assert_eq!(
        serde_json::to_value(deliveries).unwrap(),
        json!([{ "to": "home-assistant", "delivered": true }, { "to": "webhook", "delivered": true }])
    );
}

#[kroma::test]
async fn a_blank_webhook_is_skipped_and_one_that_fails_is_reported() {
    let down = FakeUpstream::new().post("/hook", |_: &Received| (500, "down"));
    let to = Destinations {
        home_assistant_url: Some("  ".into()),
        webhook_url: Some(format!("{}/hook", down.url())),
        server_network: true,
        ..Destinations::default()
    };

    let deliveries = relay::post(
        &to,
        &Message::of(&viewing("viewing.ended", None), None, None),
    )
    .await;

    assert_eq!(
        serde_json::to_value(deliveries).unwrap(),
        json!([{ "to": "webhook", "delivered": false }])
    );
}

#[kroma::test]
async fn the_webhook_of_an_account_that_does_not_manage_the_server_never_reaches_its_network() {
    let home = FakeUpstream::local().post("/hook", |_: &Received| json!({}));
    let member = Destinations {
        webhook_url: Some(format!("{}/hook", home.url())),
        mqtt_broker: Some("mqtt://127.0.0.1:1".into()),
        ..Destinations::default()
    };
    let operator = Destinations {
        server_network: true,
        mqtt_broker: None,
        ..member.clone()
    };
    let message = Message::of(&viewing("viewing.started", None), None, None);

    let refused = relay::post(&member, &message).await;
    let reached = relay::post(&operator, &message).await;

    assert_eq!(
        serde_json::to_value(refused).unwrap(),
        json!([{ "to": "webhook", "delivered": false }])
    );
    assert_eq!(
        serde_json::to_value(reached).unwrap(),
        json!([{ "to": "webhook", "delivered": true }])
    );
    assert_eq!(home.requests().len(), 1);
}

#[kroma::test]
async fn the_title_is_read_only_when_the_account_asked_for_it() {
    let app = TestApp::new(LightsModule);
    let db = app.ctx().db();
    db.execute(
        "CREATE TABLE items (id TEXT PRIMARY KEY, title TEXT NOT NULL, show_title TEXT)",
        (),
    )
    .await
    .unwrap();
    db.execute(
        "INSERT INTO items VALUES ('m1', 'Dune', NULL), ('e3', 'Chapter 3', 'Andor')",
        (),
    )
    .await
    .unwrap();
    let asked = Destinations {
        send_title: true,
        ..Destinations::default()
    };

    let movie = relay::title(&app.ctx(), &asked, "m1").await;
    let episode = relay::title(&app.ctx(), &asked, "e3").await;
    let unasked = relay::title(&app.ctx(), &Destinations::default(), "m1").await;

    assert_eq!(movie.as_deref(), Some("Dune"));
    assert_eq!(episode.as_deref(), Some("Andor"));
    assert_eq!(unasked, None);
}

#[kroma::test]
async fn a_title_the_core_cannot_give_is_left_out() {
    let app = TestApp::new(LightsModule);
    let asked = Destinations {
        send_title: true,
        ..Destinations::default()
    };

    let title = relay::title(&app.ctx(), &asked, "m1").await;

    assert_eq!(title, None);
}

#[kroma::test]
async fn a_viewing_heard_names_its_television_on_its_accounts_page_alone() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());

    viewing::heard(app.ctx(), viewing("viewing.started", Some("d1")))
        .await
        .unwrap();
    let listed: Value = app.get("/devices").await.json();
    let theirs: Value = app.signed_in(ben()).get("/devices").await.json();

    assert_eq!(listed[0]["id"], "d1");
    assert_eq!(listed[0]["name"], "Salon TV");
    assert_eq!(theirs, json!([]));
}

#[kroma::test]
async fn a_viewing_that_names_no_account_is_nobodys() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let mut anonymous = viewing("viewing.started", Some("d1"));
    anonymous.user_id = None;

    viewing::heard(app.ctx(), anonymous).await.unwrap();
    let listed: Value = app.get("/devices").await.json();

    assert_eq!(listed, json!([]));
}

#[kroma::test]
async fn a_rehearsal_with_no_webhook_set_reaches_none() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());

    let deliveries: Value = app.post("/rehearse", json!({})).await.json();

    assert_eq!(deliveries, json!([]));
}

#[test]
fn only_the_search_of_the_servers_network_requires_the_settings_permission() {
    let table = LightsModule.routes().api().unwrap();

    let gated: Vec<(&str, Option<&str>)> = table
        .routes
        .iter()
        .filter(|route| route.requires.is_some())
        .map(|route| (route.path.as_str(), route.requires.as_deref()))
        .collect();

    assert_eq!(gated, [("/hue/search", Some("settings.manage"))]);
}
