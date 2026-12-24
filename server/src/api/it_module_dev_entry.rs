use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{TestApp, installed_module, test_app};
use crate::model::Permission;

const NOTES: &str = "tv.kroma.notes";
const URI: &str = "/api/admin/modules/tv.kroma.notes/dev-entry";
const ENTRY: &str = "http://192.168.1.20:5173/src/entry.ts";

async fn register(t: &TestApp, token: &str, entry: &str) -> StatusCode {
    let body = json!({ "entry": entry });
    t.signed_in(token).put(URI, body).await.0
}

async fn dev_entry_seen_by(t: &TestApp, token: &str) -> Value {
    let (_, body) = t.signed_in(token).get("/api/modules").await;
    let notes = body
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["id"] == NOTES)
        .cloned()
        .unwrap();
    notes.get("devEntry").cloned().unwrap_or(Value::Null)
}

fn second_admin(t: &TestApp) -> String {
    let perms = [Permission::SettingsManage];
    t.account("second", &perms).1
}

#[tokio::test]
async fn the_admin_who_registered_an_entry_sees_it_in_the_module_list() {
    let t = test_app();
    installed_module(&t, NOTES, "");

    let status = register(&t, &t.token, ENTRY).await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(dev_entry_seen_by(&t, &t.token).await, ENTRY);
}

#[tokio::test]
async fn another_admin_never_sees_an_entry_they_did_not_register() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    let other = second_admin(&t);

    register(&t, &t.token, ENTRY).await;

    assert_eq!(dev_entry_seen_by(&t, &other).await, Value::Null);
}

#[tokio::test]
async fn a_removed_entry_leaves_the_module_list_and_removing_again_still_succeeds() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    register(&t, &t.token, ENTRY).await;

    let (first, _) = t.owner().delete(URI).await;
    let (second, _) = t.owner().delete(URI).await;

    assert_eq!(first, StatusCode::NO_CONTENT);
    assert_eq!(second, StatusCode::NO_CONTENT);
    assert_eq!(dev_entry_seen_by(&t, &t.token).await, Value::Null);
}

#[tokio::test]
async fn an_entry_that_is_not_an_http_url_is_refused() {
    let t = test_app();
    installed_module(&t, NOTES, "");

    let status = register(&t, &t.token, "file:///etc/passwd").await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(dev_entry_seen_by(&t, &t.token).await, Value::Null);
}

#[tokio::test]
async fn an_entry_for_a_module_the_server_does_not_hold_is_not_found() {
    let t = test_app();

    let status = register(&t, &t.token, ENTRY).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_member_without_settings_manage_can_neither_register_nor_remove() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    let member = t.member("member").1;

    let registered = register(&t, &member, ENTRY).await;
    let (removed, _) = t.signed_in(&member).delete(URI).await;

    assert_eq!(registered, StatusCode::FORBIDDEN);
    assert_eq!(removed, StatusCode::FORBIDDEN);
}
