use kroma::host::lan::LanReply;
use kroma::prelude::*;
use kroma::testing::{Received, TestApp};
use serde_json::{Value, json};

use super::{admin, ben};
use super::fake_bridge::{
    self, APP_KEY, CINEMA, RELAX, SALON, address, answering, key, other_key, pair, sent_to,
};
use crate::LightsModule;
use crate::bridge::{self, origin_of};
use crate::search::found_in;

fn reply(source: &str, headers: &[(&str, &str)]) -> LanReply {
    LanReply {
        source: source.to_string(),
        headers: headers
            .iter()
            .map(|(name, value)| ((*name).to_string(), (*value).to_string()))
            .collect(),
    }
}

#[kroma::test]
async fn a_bridge_whose_button_was_pressed_is_kept_with_the_key_it_showed() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();

    let paired: Value = app
        .post(
            "/hue/bridge",
            json!({ "address": format!(" {} ", address(&hue)) }),
        )
        .await
        .json();
    let kept: Value = app.get("/hue/bridge").await.json();
    let link = bridge::link(&app.ctx(), "ana").await.unwrap().unwrap();
    let asked: Value = sent_to(&hue, "/api")[0].json();

    assert_eq!(
        paired,
        json!({
            "id": "001788fffe123456",
            "name": "Hue Bridge",
            "address": address(&hue),
            "television": null,
            "televisionName": null
        })
    );
    assert_eq!(kept, paired);
    assert_eq!(link.peer_key, key());
    assert_eq!(link.app_key, APP_KEY);
    assert_eq!(asked, json!({ "devicetype": "kroma#server" }));
}

#[kroma::test]
async fn an_account_that_does_not_manage_the_server_cannot_reach_a_bridge_on_its_network() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let hue = fake_bridge::bridge();

    let refused = app
        .post("/hue/bridge", json!({ "address": address(&hue) }))
        .await;

    refused.expect(403);
    assert!(hue.requests().is_empty());
}

#[kroma::test]
async fn each_account_keeps_its_own_bridge() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    pair(&app, &hue).await;

    let theirs: Value = app
        .signed_in(ben().with(Permission::SettingsManage))
        .get("/hue/bridge")
        .await
        .json();

    assert_eq!(theirs, Value::Null);
}

#[kroma::test]
async fn the_bridge_kept_before_accounts_goes_with_its_rules_to_the_first_admin_who_looks() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let store = app.ctx().store();
    store
        .execute(
            "INSERT INTO bridges VALUES ('', 'b1', 'Hue Bridge', '192.168.1.20', \
             'https://192.168.1.20', ?1, 'k', NULL, 1)",
            (key().to_string(),),
        )
        .await
        .unwrap();
    store
        .execute(
            "INSERT INTO rules (room, event, light, light_name, brightness, seconds) \
             VALUES ('Salon', 'started', ?1, 'Salon', 10, 3)",
            (SALON,),
        )
        .await
        .unwrap();

    let unmanaged: Value = app.get("/hue/bridge").await.json();
    let app = app.signed_in(ben().with(Permission::SettingsManage));
    let adopted: Value = app.get("/hue/bridge").await.json();
    let rules: Value = app.get("/rules").await.json();
    let left: Value = app.signed_in(admin()).get("/hue/bridge").await.json();

    assert_eq!(unmanaged, Value::Null);
    assert_eq!(adopted["id"], "b1");
    assert_eq!(rules[0]["room"], "Salon");
    assert_eq!(left, Value::Null);
}

#[kroma::test]
async fn a_bridge_whose_button_was_not_pressed_asks_for_it_and_keeps_nothing() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let waiting =
        answering(json!([{ "error": { "type": 101, "description": "link button not pressed" } }]));
    let stranger = answering(json!([{ "error": { "type": 7, "description": "invalid value" } }]));

    let unpressed = app
        .post("/hue/bridge", json!({ "address": address(&waiting) }))
        .await;
    let refused = app
        .post("/hue/bridge", json!({ "address": address(&stranger) }))
        .await;
    let kept: Value = app.get("/hue/bridge").await.json();

    assert_eq!(
        unpressed.expect(409).json::<Value>()["error"],
        "lights.pressLinkButton"
    );
    assert_eq!(
        refused.expect(502).json::<Value>()["error"],
        "lights.notABridge"
    );
    assert_eq!(kept, Value::Null);
}

#[kroma::test]
async fn a_bridge_that_does_not_answer_is_unreachable() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let down = kroma::testing::FakeUpstream::showing(&key())
        .get("/api/0/config", |_: &Received| (500, "down"));

    let answered = app
        .post("/hue/bridge", json!({ "address": address(&down) }))
        .await;

    assert_eq!(
        answered.expect(502).json::<Value>()["error"],
        "lights.bridgeUnreachable"
    );
}

#[test]
fn an_address_is_an_ip_or_a_host_name_and_nothing_else() {
    let refused = [
        "",
        "192.168.1.2:443",
        "bridge/api",
        "user@bridge",
        "https://bridge",
        "a..b",
    ];

    let origins: Vec<Option<String>> = refused.iter().map(|address| origin_of(address)).collect();

    assert!(origins.iter().all(Option::is_none), "{origins:?}");
    assert_eq!(
        origin_of("192.168.1.20").as_deref(),
        Some("https://192.168.1.20")
    );
    assert_eq!(origin_of("fe80::1").as_deref(), Some("https://[fe80::1]"));
    assert_eq!(
        origin_of("hue-bridge.lan").as_deref(),
        Some("https://hue-bridge.lan")
    );
}

#[kroma::test]
async fn an_address_with_a_path_is_refused_before_anything_is_sent() {
    let app = TestApp::new(LightsModule).signed_in(admin());

    let refused = app
        .post("/hue/bridge", json!({ "address": "bridge/api" }))
        .await;

    assert_eq!(
        refused.expect(400).json::<Value>()["error"],
        "lights.badAddress"
    );
}

#[kroma::test]
async fn the_groups_are_the_rooms_and_zones_with_a_light_and_their_scenes() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    pair(&app, &hue).await;

    let groups: Value = app.get("/hue/groups").await.json();
    let asked = &sent_to(&hue, "/clip/v2/resource/room")[0];

    assert_eq!(
        groups,
        json!({
            "reachable": true,
            "groups": [
                { "id": SALON, "name": "Salon", "scenes": [{ "id": RELAX, "name": "Relax" }] },
                { "id": CINEMA, "name": "Cinéma", "scenes": [] }
            ]
        })
    );
    assert_eq!(asked.header("hue-application-key"), Some(APP_KEY));
}

#[kroma::test]
async fn with_no_bridge_paired_there_are_no_groups() {
    let app = TestApp::new(LightsModule).signed_in(admin());

    let groups: Value = app.get("/hue/groups").await.json();

    assert_eq!(groups, json!({ "reachable": false, "groups": [] }));
}

#[kroma::test]
async fn a_bridge_that_later_shows_another_key_is_not_trusted() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    pair(&app, &hue).await;
    kroma::http::fake::show_key(&hue.url(), other_key());

    let groups: Value = app.get("/hue/groups").await.json();

    assert_eq!(groups, json!({ "reachable": false, "groups": [] }));
    assert!(sent_to(&hue, "/clip/v2/resource/scene").is_empty());
}

#[kroma::test]
async fn unpairing_forgets_the_bridge_and_every_rule() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    pair(&app, &hue).await;
    app.post(
        "/rules/cinema",
        json!({ "room": "Salon", "light": SALON, "lightName": "Salon" }),
    )
    .await
    .expect(200);

    app.delete("/hue/bridge").await.expect(204);
    let kept: Value = app.get("/hue/bridge").await.json();
    let rules: Value = app.get("/rules").await.json();

    assert_eq!(kept, Value::Null);
    assert_eq!(rules, json!([]));
}

#[kroma::test]
async fn a_network_that_cannot_be_searched_finds_no_bridge() {
    let app = TestApp::new(LightsModule).signed_in(admin());

    let found: Value = app.post("/hue/search", json!({})).await.json();

    assert_eq!(found, json!([]));
}

#[test]
fn each_bridge_that_answers_a_search_is_found_once_at_the_address_it_answered_from() {
    let replies = [
        reply("192.168.1.20", &[("hue-bridgeid", "001788FFFE123456")]),
        reply("192.168.1.20", &[("HUE-BRIDGEID", " 001788fffe123456 ")]),
        reply("192.168.1.30", &[("server", "Linux UPnP/1.0 Sonos")]),
        reply("192.168.1.40", &[("hue-bridgeid", "")]),
    ];

    let found = serde_json::to_value(found_in(&replies)).unwrap();

    assert_eq!(
        found,
        json!([{ "id": "001788fffe123456", "address": "192.168.1.20" }])
    );
}
