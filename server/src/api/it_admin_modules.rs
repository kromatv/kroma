use axum::http::StatusCode;
use kroma_module_supervisor::INSTALLED_DIR;
use serde_json::{json, Value};

use super::test_support::{installed_module, test_app, text, TestApp};

const NOTES: &str = "tv.kroma.notes";
const TIDES: &str = "tv.kroma.tides";

fn built_for_one_machine(t: &TestApp, id: &str) {
    installed_module(t, id, "");
    let installed = t.state.config.data_dir.join(INSTALLED_DIR);
    std::fs::write(installed.join(id).join("module"), "a program").unwrap();
}

async fn asked(t: &TestApp, id: &str, what: &str) -> (StatusCode, String) {
    let uri = format!("/api/admin/modules/{id}/{what}");
    text(&t.app, "POST", &uri, Some(&t.token), None).await
}

async fn switched(t: &TestApp, id: &str, on: bool) -> Value {
    let uri = format!("/api/admin/modules/{id}/enabled");
    let (status, body) = t.owner().post(&uri, json!({ "enabled": on })).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    body
}

#[tokio::test]
async fn the_list_says_which_modules_ship_code_to_run() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    built_for_one_machine(&t, TIDES);

    let (_, listed) = t.owner().get("/api/admin/modules").await;

    let ships_code: Vec<_> = listed
        .as_array()
        .unwrap()
        .iter()
        .map(|m| (&m["id"], &m["hasSidecar"], &m["removable"], &m["running"]))
        .collect();
    assert_eq!(
        json!(ships_code),
        json!([[NOTES, false, true, false], [TIDES, true, true, false]])
    );
}

#[tokio::test]
async fn a_module_that_cannot_start_is_switched_on_all_the_same_and_the_answer_says_why() {
    let t = test_app();
    built_for_one_machine(&t, TIDES);

    let on = switched(&t, TIDES, true).await;

    assert_eq!(on["enabled"], true);
    assert!(on["warning"].as_str().unwrap().contains(TIDES), "{on}");
}

#[tokio::test]
async fn switching_a_module_that_is_not_installed_starts_nothing() {
    let t = test_app();
    installed_module(&t, NOTES, "");

    let on = switched(&t, TIDES, true).await;

    assert_eq!(on, json!({ "id": TIDES, "enabled": true, "warning": null }));
}

#[tokio::test]
async fn a_module_switched_off_is_neither_restarted_nor_installed_again() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    switched(&t, NOTES, false).await;

    for what in ["restart", "reinstall"] {
        let answer = asked(&t, NOTES, what).await;

        let refused = (StatusCode::BAD_REQUEST, "module is disabled".to_owned());
        assert_eq!(answer, refused, "{what}");
    }
}

#[tokio::test]
async fn a_restart_answers_whether_the_module_runs_or_why_it_does_not() {
    let t = test_app();
    installed_module(&t, NOTES, "");
    built_for_one_machine(&t, TIDES);

    let (_, notes) = asked(&t, NOTES, "restart").await;
    let (status, tides) = asked(&t, TIDES, "restart").await;

    assert_eq!(notes, r#"{"restarted":true,"running":false}"#);
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(tides.starts_with("restart failed: "), "{tides}");
}

#[tokio::test]
async fn a_module_that_came_as_a_file_has_nowhere_to_be_fetched_from_again() {
    let t = test_app();
    installed_module(&t, NOTES, "");

    let (status, why) = asked(&t, NOTES, "reinstall").await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(why, "this module has no recorded source to reinstall from");
}
