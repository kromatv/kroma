use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{
    installed_module, point_store_at, registry_serving, send, store_row, test_app, text, TestApp,
};

const VPN: &str = "tv.kroma.vpn";

fn build(file: &str) -> Value {
    json!({
        "schemaVersion": 3,
        "artifacts": [{ "target": null, "url": format!("https://127.0.0.1:1/{file}.kmod"), "size": 3, "sha256": "aa" }],
    })
}

async fn vpn_with_a_newer_version() -> TestApp {
    let t = test_app();
    installed_module(&t, VPN, "");
    let mut newest = build("2");
    newest["id"] = json!(VPN);
    newest["name"] = json!("VPN");
    newest["version"] = json!("2.0.0");
    let record = json!({
        "apiVersion": 1, "id": VPN, "name": "VPN", "latest": "2.0.0",
        "versions": { "2.0.0": build("2"), "1.0.0": build("1") },
    });
    point_store_at(&t, &registry_serving(json!([newest]), &[(VPN, record)]).await);
    t
}

async fn keep(t: &TestApp, id: &str, held: bool) -> (StatusCode, String) {
    let uri = format!("/api/admin/modules/{id}/held");
    text(&t.app, "POST", &uri, Some(&t.token), Some(json!({ "held": held }))).await
}

#[tokio::test]
async fn a_kept_module_offers_no_update_until_it_is_released() {
    let t = vpn_with_a_newer_version().await;

    let before = store_row(&t).await;
    let (status, _) = keep(&t, VPN, true).await;
    let kept = store_row(&t).await;
    keep(&t, VPN, false).await;
    let released = store_row(&t).await;

    let read = |row: &Value| json!([row["updateAvailable"], row["version"]]);
    assert_eq!(status, StatusCode::OK);
    assert_eq!(read(&before), json!([true, "2.0.0"]));
    assert_eq!(read(&kept), json!([false, "2.0.0"]));
    assert_eq!(read(&released), json!([true, "2.0.0"]));
}

#[tokio::test]
async fn updating_everything_leaves_a_kept_module_alone() {
    let t = vpn_with_a_newer_version().await;
    keep(&t, VPN, true).await;

    let uri = "/api/admin/store/update";
    let (_, outcome) = send(&t.app, "POST", uri, Some(&t.token), Some(json!({}))).await;

    assert_eq!(
        outcome,
        json!({ "updated": [], "failed": [], "needsConsent": [] })
    );
}

#[tokio::test]
async fn a_kept_module_is_repaired_at_the_version_it_is_kept_at() {
    let t = vpn_with_a_newer_version().await;
    let dir = t.state.config.data_dir.join("installed").join(VPN);
    let origin = json!({ "kind": "registry", "url": "https://x/1.kmod", "installedAt": 1, "official": true, "held": true });
    std::fs::write(dir.join("origin.json"), origin.to_string()).unwrap();

    let uri = "/api/admin/modules/tv.kroma.vpn/reinstall";
    let (_, message) = text(&t.app, "POST", uri, Some(&t.token), None).await;

    assert!(message.contains("127.0.0.1:1/1.kmod"), "{message}");
}

#[tokio::test]
async fn a_module_that_is_not_installed_cannot_be_kept() {
    let t = test_app();

    let (status, message) = keep(&t, VPN, true).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(message, "module is not installed");
}

#[tokio::test]
async fn an_account_that_does_not_manage_the_server_keeps_nothing() {
    let t = vpn_with_a_newer_version().await;

    let uri = "/api/admin/modules/tv.kroma.vpn/held";
    let (status, _) = send(&t.app, "POST", uri, None, Some(json!({ "held": true }))).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert!(!t.supervisor.origin(VPN).held);
}
