use kroma::prelude::*;
use kroma::testing::{FakeUpstream, Received, TestApp};
use serde_json::{json, Value};

use super::{admin, ben, hook, viewing, viewing_of};
use crate::{viewing as heard, LightsModule};

fn webhooks(home_assistant: &str, other: &str) -> Value {
    json!({ "homeAssistantUrl": home_assistant, "webhookUrl": other, "sendTitle": false })
}

#[kroma::test]
async fn an_account_keeps_its_own_webhooks_and_another_sees_none_of_them() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());

    let kept: Value = app
        .put(
            "/automation",
            webhooks(" https://hooks.nabu.casa/abc ", "https://example.org/kroma"),
        )
        .await
        .json();
    let read: Value = app.get("/automation").await.json();
    let theirs: Value = app.signed_in(ben()).get("/automation").await.json();

    assert_eq!(kept["homeAssistantUrl"], "https://hooks.nabu.casa/abc");
    assert_eq!(kept["webhookUrl"], "https://example.org/kroma");
    assert_eq!(read, kept);
    assert_eq!(theirs["homeAssistantUrl"], Value::Null);
    assert_eq!(theirs["mqttPasswordSet"], false);
}

#[kroma::test]
async fn a_local_address_is_kept_only_for_an_account_that_manages_the_server() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let local = webhooks("http://homeassistant.local:8123/api/webhook/k", "");

    let refused = app.put("/automation", local.clone()).await;
    let app = app.signed_in(admin());
    let kept: Value = app.put("/automation", local).await.json();

    assert_eq!(
        refused.expect(400).json::<Value>()["error"],
        "lights.localAddress"
    );
    assert_eq!(
        kept["homeAssistantUrl"],
        "http://homeassistant.local:8123/api/webhook/k"
    );
    assert_eq!(kept["webhookUrl"], Value::Null);
}

#[kroma::test]
async fn an_address_that_is_not_a_web_address_is_refused() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let long = format!("https://example.org/{}", "a".repeat(2100));

    let mut statuses = Vec::new();
    for url in [
        "homeassistant.local",
        "ftp://example.org",
        "https://u@example.org",
        &long,
    ] {
        let answered = app.put("/automation", webhooks(url, "")).await;
        statuses.push(answered.expect(400).json::<Value>()["error"].clone());
    }

    assert_eq!(statuses, vec![json!("lights.badUrl"); 4]);
}

#[kroma::test]
async fn a_broker_is_for_an_account_that_manages_the_server_alone() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());
    let broker = json!({ "mqttBroker": "mqtt://homeassistant.local" });

    let refused = app.put("/automation", broker.clone()).await;
    let app = app.signed_in(admin());
    let malformed = app
        .put("/automation", json!({ "mqttBroker": "http://broker.lan" }))
        .await;
    let kept: Value = app.put("/automation", broker).await.json();

    refused.expect(403);
    assert_eq!(
        malformed.expect(400).json::<Value>()["error"],
        "lights.badBroker"
    );
    assert_eq!(kept["mqttBroker"], "mqtt://homeassistant.local");
}

#[kroma::test]
async fn the_password_is_kept_when_left_out_and_cleared_when_emptied_or_with_the_broker() {
    let app = TestApp::new(LightsModule).signed_in(admin());
    let broker = |password: Value| {
        json!({
            "mqttBroker": "mqtt://broker.lan",
            "mqttUser": " kroma ",
            "mqttPassword": password,
            "mqttTopic": "home/tv"
        })
    };

    let set: Value = app.put("/automation", broker(json!("secret"))).await.json();
    let kept: Value = app.put("/automation", broker(Value::Null)).await.json();
    let emptied: Value = app.put("/automation", broker(json!(""))).await.json();
    app.put("/automation", broker(json!("secret")))
        .await
        .expect(200);
    let unset: Value = app
        .put("/automation", json!({ "mqttUser": "kroma" }))
        .await
        .json();

    assert_eq!(set["mqttPasswordSet"], true);
    assert_eq!(set["mqttUser"], "kroma");
    assert_eq!(set["mqttTopic"], "home/tv");
    assert!(set.get("mqttPassword").is_none());
    assert_eq!(kept["mqttPasswordSet"], true);
    assert_eq!(emptied["mqttPasswordSet"], false);
    assert_eq!(unset["mqttBroker"], Value::Null);
    assert_eq!(unset["mqttUser"], Value::Null);
    assert_eq!(unset["mqttPasswordSet"], false);
}

#[kroma::test]
async fn the_account_says_whether_it_reaches_the_servers_network() {
    let app = TestApp::new(LightsModule).signed_in(User::fixture());

    let plain: Value = app.get("/account").await.json();
    let managing: Value = app.signed_in(admin()).get("/account").await.json();

    assert_eq!(plain, json!({ "serverNetwork": false }));
    assert_eq!(managing, json!({ "serverNetwork": true }));
}

#[kroma::test]
async fn a_viewing_goes_to_the_webhook_of_the_account_that_plays_it_and_no_other() {
    let home: FakeUpstream = hook();
    let app = TestApp::new(LightsModule).signed_in(admin());
    app.put(
        "/automation",
        json!({ "webhookUrl": format!("{}/hook", home.url()), "sendTitle": false }),
    )
    .await
    .expect(200);

    heard::heard(app.ctx(), viewing_of("ben", "viewing.started", Some("d2")))
        .await
        .unwrap();
    heard::heard(app.ctx(), viewing("viewing.paused", Some("d1")))
        .await
        .unwrap();
    let sent: Vec<Value> = home.requests().iter().map(Received::json).collect();

    assert_eq!(sent.len(), 1);
    assert_eq!(sent[0]["event"], "paused");
    assert_eq!(sent[0]["device"]["id"], "d1");
}
