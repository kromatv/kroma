use kroma::prelude::*;
use kroma::testing::{FakeUpstream, Received, TestApp};
use serde_json::{Value, json};

use crate::relay::{self, Destinations, Message};
use crate::viewing::{self, Viewing};
use crate::{LightsModule, devices};

mod fake_bridge;
mod hue_bridge;
mod hue_rules;
mod hue_television;
mod mqtt;

fn admin() -> User {
    User::fixture().with(Permission::SettingsManage)
}

fn viewing(topic: &str, device: Option<&str>) -> Viewing {
    serde_json::from_value(json!({
        "type": topic,
        "sessionId": "s1",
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
        ..Destinations::default()
    }
}

#[kroma::test]
async fn a_device_heard_playing_is_listed_and_keeps_the_room_the_admin_gives_it() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let salon = viewing("viewing.started", Some("d1")).device;
    devices::remember(&app.ctx(), &salon).await.unwrap();

    app.put("/devices/d1/room", json!({ "room": " Salon " }))
        .await
        .expect(204);
    let listed: Value = app.get("/devices").await.json();
    let room = devices::remember(&app.ctx(), &salon).await.unwrap();

    assert_eq!(listed[0]["id"], "d1");
    assert_eq!(listed[0]["name"], "Salon TV");
    assert_eq!(listed[0]["room"], "Salon");
    assert_eq!(room.as_deref(), Some("Salon"));
}

#[kroma::test]
async fn a_room_left_blank_is_cleared_and_an_unknown_device_is_not_found() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let salon = viewing("viewing.started", Some("d1")).device;
    devices::remember(&app.ctx(), &salon).await.unwrap();
    app.put("/devices/d1/room", json!({ "room": "Salon" }))
        .await
        .expect(204);

    app.put("/devices/d1/room", json!({ "room": "  " }))
        .await
        .expect(204);
    let unknown = app
        .put("/devices/d9/room", json!({ "room": "Salon" }))
        .await;
    let listed: Value = app.get("/devices").await.json();

    assert_eq!(listed[0]["room"], Value::Null);
    unknown.expect(404);
}

#[kroma::test]
async fn a_device_the_server_cannot_name_is_not_remembered() {
    let app = TestApp::new(LightsModule).signed_in(admin());

    let room = devices::remember(&app.ctx(), &viewing("viewing.started", None).device).await;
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
        send_title: false,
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
async fn the_title_is_read_only_when_the_admin_asked_for_it() {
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
async fn a_viewing_heard_names_its_television_on_the_page() {
    let app = TestApp::new(LightsModule).signed_in(admin());

    viewing::heard(app.ctx(), viewing("viewing.started", Some("d1")))
        .await
        .unwrap();
    let listed: Value = app.get("/devices").await.json();

    assert_eq!(listed[0]["id"], "d1");
    assert_eq!(listed[0]["name"], "Salon TV");
}

#[kroma::test]
async fn a_rehearsal_with_no_webhook_set_reaches_none() {
    let app = TestApp::new(LightsModule).signed_in(admin());

    let deliveries: Value = app.post("/rehearse", json!({})).await.json();

    assert_eq!(deliveries, json!([]));
}

#[test]
fn every_route_requires_the_settings_permission() {
    let table = LightsModule.routes().api().unwrap();

    let requires: Vec<Option<&str>> = table.routes.iter().map(|r| r.requires.as_deref()).collect();

    assert_eq!(requires, [Some("settings.manage"); 13]);
}
