use kroma::prelude::*;
use kroma::testing::{Fake, StubHost, TestApp};
use serde_json::json;

use crate::port::contract::vpn::{method, Point};
use crate::port::BandwidthView;
use crate::VpnModule;

fn admin() -> User {
    User::fixture().with(Permission::SettingsManage)
}

fn app(host: StubHost) -> TestApp {
    TestApp::with_host(VpnModule, host).signed_in(admin())
}

#[tokio::test]
async fn the_card_reports_an_unconfigured_tunnel_and_no_engine() {
    let app = app(StubHost::new());

    let view: serde_json::Value = app.get("/vpn").await.expect(200).json();

    assert_eq!(view["wgConfigured"], json!(false));
    assert_eq!(view["bridgeRunning"], json!(false));
    assert_eq!(view["localPort"], json!(25345));
    assert_eq!(view["status"], json!(null));
}

#[tokio::test]
async fn the_attribute_routes_refuse_an_account_that_cannot_manage_settings() {
    let app = TestApp::with_host(VpnModule, StubHost::new()).signed_in(User::fixture());

    app.put("/vpn", json!({ "localPort": 26000 }))
        .await
        .expect(403);
    app.post("/vpn/test", json!({})).await.expect(403);
    app.delete("/vpn/mullvad").await.expect(403);
}

#[tokio::test]
async fn saving_a_port_writes_it_and_answers_whether_a_tunnel_is_configured() {
    let app = app(StubHost::new());

    let saved: serde_json::Value = app
        .put("/vpn", json!({ "localPort": 26000 }))
        .await
        .expect(200)
        .json();

    assert_eq!(saved, json!({ "ok": true, "wgConfigured": false }));
    assert_eq!(
        app.host().settings_written()[0]["vpnLocalPort"],
        json!(26000)
    );
}

#[tokio::test]
async fn saving_a_config_stores_it_trimmed() {
    let app = app(StubHost::new());

    app.put("/vpn", json!({ "wgConfig": "  \n" }))
        .await
        .expect(200);

    assert_eq!(app.host().settings_written()[0]["vpnWgConfig"], json!(""));
}

#[tokio::test]
async fn saving_nothing_writes_nothing() {
    let app = app(StubHost::new());

    app.put("/vpn", json!({})).await.expect(200);

    assert!(app.host().settings_written().is_empty());
}

#[tokio::test]
async fn a_seal_test_with_no_engine_says_there_is_no_proxy() {
    let app = app(StubHost::new());

    let result: serde_json::Value = app.post("/vpn/test", json!({})).await.expect(200).json();

    assert_eq!(result["sealed"], json!(false));
    assert_eq!(result["error"], json!("no VPN proxy configured"));
}

#[tokio::test]
async fn bandwidth_asks_the_engine_for_the_day_when_the_window_is_unknown() {
    let host = Fake::<Point>::new()
        .answers::<method::Bandwidth>(|ask| {
            Ok(Some(BandwidthView {
                range: ask.range,
                ..BandwidthView::default()
            }))
        })
        .serve(StubHost::new())
        .await;
    let app = app(host);

    let view: serde_json::Value = app
        .get("/vpn/bandwidth?range=live")
        .await
        .expect(200)
        .json();

    assert_eq!(view["range"], json!("24h"));
}

#[tokio::test]
async fn bandwidth_with_no_engine_is_null() {
    let app = app(StubHost::new());

    let view: serde_json::Value = app.get("/vpn/bandwidth?range=7d").await.expect(200).json();

    assert_eq!(view, json!(null));
}

#[tokio::test]
async fn disconnecting_mullvad_forgets_the_tunnel() {
    let app = app(StubHost::new());

    app.delete("/vpn/mullvad").await.expect(204);

    assert_eq!(app.host().settings_written()[0]["vpnWgConfig"], json!(""));
}
