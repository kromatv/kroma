use kroma::testing::{FakeUpstream, Received, TestApp};
use serde_json::{Value, json};

use super::fake_bridge::{self, CINEMA, RELAX, SALON, pair, sent_to};
use super::{admin, ben, viewing};
use crate::{LightsModule, viewing as heard};

fn rule(event: &str, action: Value) -> Value {
    let mut rule = json!({
        "room": "Salon",
        "event": event,
        "light": SALON,
        "lightName": "Salon",
        "seconds": 3
    });
    rule.as_object_mut()
        .unwrap()
        .extend(action.as_object().unwrap().clone());
    rule
}

async fn placed_in_the_salon(app: &TestApp) {
    heard::heard(app.ctx(), viewing("viewing.started", Some("d1")))
        .await
        .unwrap();
    app.put("/devices/room", json!({ "id": "d1", "room": "Salon" }))
        .await
        .expect(204);
}

fn played(bridge: &FakeUpstream, resource: &str) -> Vec<Value> {
    sent_to(bridge, &format!("/clip/v2/resource/{resource}"))
        .iter()
        .map(Received::json)
        .collect()
}

#[kroma::test]
async fn the_cinema_rules_take_a_room_low_then_back_up_through_the_credits() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let other = json!({ "room": "Bureau", "light": CINEMA, "lightName": "Cinéma" });
    app.post("/rules/cinema", other).await.expect(200);
    app.post("/rules", rule("paused", json!({ "brightness": 70 })))
        .await
        .expect(200);

    let made: Vec<Value> = app
        .post(
            "/rules/cinema",
            json!({ "room": " Salon ", "light": SALON, "lightName": "Salon" }),
        )
        .await
        .json();
    let every: Vec<Value> = app.get("/rules").await.json();

    let steps: Vec<(String, u64, u64)> = made
        .iter()
        .map(|made| {
            let event = made["event"].as_str().unwrap().to_string();
            (
                event,
                made["brightness"].as_u64().unwrap(),
                made["seconds"].as_u64().unwrap(),
            )
        })
        .collect();
    assert_eq!(
        steps,
        [
            ("started".into(), 10, 3),
            ("paused".into(), 40, 2),
            ("resumed".into(), 10, 2),
            ("credits".into(), 60, 30),
            ("ended".into(), 100, 5),
            ("stopped".into(), 100, 3),
        ]
    );
    assert!(
        made.iter()
            .all(|made| made["room"] == "Salon" && made["light"] == SALON)
    );
    assert_eq!(every.len(), 12);
}

#[kroma::test]
async fn a_rule_must_name_a_room_an_event_a_light_and_one_thing_to_do() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let mut no_room = rule("started", json!({ "brightness": 10 }));
    no_room["room"] = json!("  ");
    let mut not_a_light = rule("started", json!({ "brightness": 10 }));
    not_a_light["light"] = json!("../../config");
    let refused = [
        no_room,
        not_a_light,
        rule("rewound", json!({ "brightness": 10 })),
        rule("started", json!({})),
        rule("started", json!({ "scene": RELAX, "brightness": 10 })),
        rule("started", json!({ "scene": "relax" })),
        rule("started", json!({ "brightness": 101 })),
        rule("started", json!({ "brightness": 10, "seconds": 3601 })),
    ];

    let mut statuses = Vec::new();
    for body in refused {
        statuses.push(app.post("/rules", body).await.status().as_u16());
    }
    let cinema = app
        .post(
            "/rules/cinema",
            json!({ "room": "Salon", "light": "nope", "lightName": "Salon" }),
        )
        .await;

    assert_eq!(statuses, [400; 8]);
    cinema.expect(400);
}

#[kroma::test]
async fn a_rule_added_is_listed_until_it_is_removed() {
    let app = TestApp::new(LightsModule).signed_in(admin());

    let added: Value = app
        .post(
            "/rules",
            rule("started", json!({ "scene": RELAX, "sceneName": "Relax" })),
        )
        .await
        .json();
    let listed: Value = app.get("/rules").await.json();
    app.delete(&format!("/rules/{}", added["id"]))
        .await
        .expect(204);
    let again = app.delete(&format!("/rules/{}", added["id"])).await;
    let left: Value = app.get("/rules").await.json();

    assert_eq!(listed, json!([added]));
    assert_eq!(added["sceneName"], "Relax");
    assert_eq!(added["brightness"], Value::Null);
    again.expect(404);
    assert_eq!(left, json!([]));
}

#[kroma::test]
async fn a_viewing_in_a_room_dims_its_light_as_the_rule_says() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    pair(&app, &hue).await;
    placed_in_the_salon(&app).await;
    app.post(
        "/rules/cinema",
        json!({ "room": "Salon", "light": SALON, "lightName": "Salon" }),
    )
    .await
    .expect(200);

    heard::heard(app.ctx(), viewing("viewing.paused", Some("d1")))
        .await
        .unwrap();

    assert_eq!(
        played(&hue, &format!("grouped_light/{SALON}")),
        [json!({
            "on": { "on": true },
            "dimming": { "brightness": 40 },
            "dynamics": { "duration": 2000 }
        })]
    );
}

#[kroma::test]
async fn a_scene_rule_recalls_its_scene_and_a_dark_one_turns_the_light_off() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    pair(&app, &hue).await;
    placed_in_the_salon(&app).await;
    app.post(
        "/rules",
        rule("ended", json!({ "scene": RELAX, "sceneName": "Relax" })),
    )
    .await
    .expect(200);
    app.post("/rules", rule("ended", json!({ "brightness": 0 })))
        .await
        .expect(200);

    heard::heard(app.ctx(), viewing("viewing.ended", Some("d1")))
        .await
        .unwrap();

    assert_eq!(
        played(&hue, &format!("scene/{RELAX}")),
        [json!({ "recall": { "action": "active", "duration": 3000 } })]
    );
    assert_eq!(
        played(&hue, &format!("grouped_light/{SALON}")),
        [json!({ "on": { "on": false }, "dynamics": { "duration": 3000 } })]
    );
}

#[kroma::test]
async fn a_rule_the_bridge_refuses_does_not_keep_the_next_one_from_playing() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::answering(json!([{ "success": { "username": "app-key-1" } }]))
        .put(
            &format!("/clip/v2/resource/scene/{RELAX}"),
            |_: &Received| (503, "busy"),
        )
        .put(
            &format!("/clip/v2/resource/grouped_light/{SALON}"),
            |_: &Received| json!({}),
        );
    pair(&app, &hue).await;
    placed_in_the_salon(&app).await;
    app.post("/rules", rule("started", json!({ "scene": RELAX })))
        .await
        .expect(200);
    app.post("/rules", rule("started", json!({ "brightness": 10 })))
        .await
        .expect(200);

    heard::heard(app.ctx(), viewing("viewing.started", Some("d1")))
        .await
        .unwrap();

    assert_eq!(played(&hue, &format!("scene/{RELAX}")).len(), 1);
    assert_eq!(played(&hue, &format!("grouped_light/{SALON}")).len(), 1);
}

#[kroma::test]
async fn a_television_with_no_room_or_no_bridge_paired_lights_nothing() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    app.post(
        "/rules/cinema",
        json!({ "room": "Salon", "light": SALON, "lightName": "Salon" }),
    )
    .await
    .expect(200);

    heard::heard(app.ctx(), viewing("viewing.started", Some("d1")))
        .await
        .unwrap();
    placed_in_the_salon(&app).await;
    heard::heard(app.ctx(), viewing("viewing.paused", Some("d1")))
        .await
        .unwrap();

    assert!(hue.requests().is_empty());
}

#[kroma::test]
async fn another_accounts_rules_are_neither_listed_nor_removed_nor_played() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let hue = fake_bridge::bridge();
    pair(&app, &hue).await;
    placed_in_the_salon(&app).await;
    let app = app.signed_in(ben());
    let theirs: Value = app
        .post("/rules", rule("paused", json!({ "brightness": 70 })))
        .await
        .json();
    let app = app.signed_in(admin());

    let listed: Value = app.get("/rules").await.json();
    let removed = app.delete(&format!("/rules/{}", theirs["id"])).await;
    heard::heard(app.ctx(), viewing("viewing.paused", Some("d1")))
        .await
        .unwrap();

    assert_eq!(listed, json!([]));
    removed.expect(404);
    assert!(played(&hue, &format!("grouped_light/{SALON}")).is_empty());
}
