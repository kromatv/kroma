use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, installed_module, send, test_app, text};

const NOTES: &str = "com.example.notes";
const NEEDS_NOTES: &str = r#", "dependencies": { "com.example.notes": "^1.0.0" }"#;

async fn uninstall(t: &TestApp, target: &str) -> (StatusCode, Value) {
    let uri = format!("/api/admin/store/{target}");
    send(&t.app, "DELETE", &uri, Some(&t.token), None).await
}

fn is_installed(t: &TestApp, id: &str) -> bool {
    let installed = kroma_module_supervisor::INSTALLED_DIR;
    t.state.config.data_dir.join(installed).join(id).exists()
}

async fn operation_heard(t: &TestApp, target: &str) -> [Value; 2] {
    let mut bus = t.state.events.subscribe();
    uninstall(t, target).await;
    let heard: Vec<Value> = std::iter::from_fn(|| bus.try_recv().ok())
        .map(|envelope| serde_json::from_str(envelope.payload_unrouted()).unwrap())
        .filter(|event: &Value| event["type"].as_str().unwrap().starts_with("module.op."))
        .collect();
    heard.try_into().unwrap()
}

#[tokio::test]
async fn a_module_another_one_needs_is_kept_and_says_who_needs_it() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    installed_module(&t, "com.example.journal", NEEDS_NOTES);

    let (status, body) = uninstall(&t, NOTES).await;

    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(body["dependents"], json!(["com.example.journal"]));
    assert!(is_installed(&t, NOTES));
}

#[tokio::test]
async fn a_module_another_one_needs_goes_when_it_is_forced() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    installed_module(&t, "com.example.journal", NEEDS_NOTES);

    let (status, body) = uninstall(&t, &format!("{NOTES}?force=true")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "ok": true }));
    assert!(!is_installed(&t, NOTES));
    assert!(is_installed(&t, "com.example.journal"));
}

#[tokio::test]
async fn a_module_that_is_not_installed_cannot_be_removed() {
    let t = test_app();

    let uri = format!("/api/admin/store/{NOTES}");
    let (status, reason) = text(&t.app, "DELETE", &uri, Some(&t.token), None).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(reason.starts_with("uninstall failed: "), "{reason}");
}

#[tokio::test]
async fn an_admin_page_hears_a_removal_start_and_how_it_ended() {
    let t = test_app();
    installed_module(&t, NOTES, "");

    let [started, finished] = operation_heard(&t, NOTES).await;
    let [_, failed] = operation_heard(&t, NOTES).await;

    assert_eq!(started["type"], "module.op.started");
    assert_eq!(started["kind"], "uninstall");
    assert_eq!(finished["op"], started["op"]);
    assert!(finished["error"].is_null());
    assert!(failed["error"].is_string());
}
