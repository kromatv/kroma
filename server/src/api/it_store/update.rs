use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{point_store_at, registry_serving, send, test_app, text, TestApp};

const VPN: &str = "tv.kroma.vpn";
const UNREACHABLE: &str = "https://127.0.0.1:1/2.kmod";

fn installed(t: &TestApp, kind: &str, manifest: Value) {
    let id = manifest["id"].as_str().unwrap();
    let installed = kroma_module_supervisor::INSTALLED_DIR;
    let dir = t.state.config.data_dir.join(installed).join(id);
    std::fs::create_dir_all(&dir).unwrap();
    let origin = json!({ "kind": kind, "installedAt": 1, "official": true });
    std::fs::write(dir.join("module.json"), manifest.to_string()).unwrap();
    std::fs::write(dir.join("origin.json"), origin.to_string()).unwrap();
}

fn installed_from(t: &TestApp, kind: &str) {
    let manifest = json!({ "schemaVersion": 3, "id": VPN, "name": "VPN", "version": "1.0.0" });
    installed(t, kind, manifest);
}

async fn offer(t: &TestApp, version: &str) {
    offer_needing(t, version, json!({})).await;
}

async fn offer_needing(t: &TestApp, version: &str, dependencies: Value) {
    let index = json!([{
        "schemaVersion": 3, "id": VPN, "name": "VPN", "version": version, "dependencies": dependencies,
        "artifacts": [{ "target": null, "url": UNREACHABLE, "size": 3, "sha256": "aa" }],
    }]);
    point_store_at(t, &registry_serving(index, &[]).await);
}

async fn update(t: &TestApp, body: Value) -> Value {
    let uri = "/api/admin/store/update";
    let (status, outcome) = send(&t.app, "POST", uri, Some(&t.token), Some(body)).await;
    assert_eq!(status, StatusCode::OK, "{outcome}");
    outcome
}

#[tokio::test]
async fn an_update_that_cannot_be_downloaded_is_reported_with_its_reason() {
    let t = test_app();
    installed_from(&t, "registry");
    offer(&t, "2.0.0").await;

    let body = update(&t, json!({})).await;

    assert_eq!(body["updated"], json!([]));
    assert_eq!(body["needsConsent"], json!([]));
    assert_eq!(body["failed"][0]["id"], json!(VPN), "{body}");
}

#[tokio::test]
async fn a_module_no_catalog_installed_waits_for_an_operator() {
    let t = test_app();
    installed_from(&t, "upload");
    offer(&t, "2.0.0").await;

    let body = update(&t, json!({})).await;

    assert_eq!(
        body,
        json!({ "updated": [], "failed": [], "needsConsent": [VPN] })
    );
}

#[tokio::test]
async fn an_update_an_enabled_module_could_not_follow_is_not_made() {
    let t = test_app();
    installed_from(&t, "registry");
    let app = json!({
        "schemaVersion": 3, "id": "tv.kroma.app", "name": "App", "version": "1.0.0",
        "dependencies": { VPN: "^1" },
    });
    installed(&t, "registry", app);
    offer(&t, "2.0.0").await;

    let body = update(&t, json!({})).await;

    let error = body["failed"][0]["error"].as_str().unwrap_or_default();
    assert!(error.contains("update tv.kroma.app first"), "{body}");
}

#[tokio::test]
async fn an_update_that_needs_a_module_no_catalog_has_is_not_made() {
    let t = test_app();
    installed_from(&t, "registry");
    offer_needing(&t, "2.0.0", json!({ "tv.kroma.nowhere": "^1" })).await;

    let body = update(&t, json!({})).await;

    let error = body["failed"][0]["error"].as_str().unwrap_or_default();
    assert!(error.contains("tv.kroma.nowhere"), "{body}");
}

#[tokio::test]
async fn an_update_touches_only_the_modules_it_was_asked_for() {
    let t = test_app();
    installed_from(&t, "registry");
    offer(&t, "2.0.0").await;

    let body = update(&t, json!({ "ids": ["tv.kroma.app"] })).await;

    assert_eq!(
        body,
        json!({ "updated": [], "failed": [], "needsConsent": [] })
    );
}

#[tokio::test]
async fn an_update_says_when_the_catalog_cannot_be_read() {
    let t = test_app();
    installed_from(&t, "registry");
    point_store_at(&t, "http://127.0.0.1:1/registry.json");

    let (status, message) = text(
        &t.app,
        "POST",
        "/api/admin/store/update",
        Some(&t.token),
        Some(json!({})),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(message.starts_with("update failed: registry"), "{message}");
}

#[tokio::test]
async fn a_start_goes_on_with_the_modules_it_has_when_none_can_be_updated() {
    let t = test_app();
    installed_from(&t, "registry");
    offer(&t, "2.0.0").await;

    let updated = kroma_module_store::update::auto_update(&t.state, &t.supervisor).await;

    assert!(updated.is_empty());
    assert_eq!(t.supervisor.installed_manifests()[0].version, "1.0.0");
}

#[tokio::test]
async fn a_start_with_no_catalog_in_reach_updates_nothing() {
    let t = test_app();
    installed_from(&t, "registry");
    point_store_at(&t, "http://127.0.0.1:1/registry.json");

    assert!(
        kroma_module_store::update::auto_update(&t.state, &t.supervisor)
            .await
            .is_empty()
    );
}
