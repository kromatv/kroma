mod uninstall;

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{
    TestApp, get, installed_module, read_setting, seed_session, send, test_app,
};
use crate::db;
use crate::model::Permission;

const NOTES: &str = "com.example.notes";
const FORM: &str = "/api/admin/modules/com.example.notes/config";

const CONFIG: &str = r#", "config": [
    { "key": "limit", "label": "config.limit", "type": "number", "default": "10",
      "min": 1, "max": 50, "help": "config.limitHelp" },
    { "key": "apiKey", "label": "config.apiKey", "type": "string", "secret": true }
]"#;

fn notes_installed(t: &TestApp) -> String {
    let token = installed_module(t, NOTES, CONFIG);
    let locales = t
        .state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(NOTES)
        .join("locales");
    std::fs::create_dir_all(&locales).unwrap();
    for (code, limit) in [("en", "Notes per title"), ("fr", "Notes par titre")] {
        let catalog = json!({ "config.limit": limit, "config.limitHelp": "1 to 50" });
        std::fs::write(locales.join(format!("{code}.json")), catalog.to_string()).unwrap();
    }
    db::set_user_language(&t.state.db, &t.user_id, Some("fr")).unwrap();
    token
}

async fn save(t: &TestApp, patch: Value) -> (StatusCode, Value) {
    send(&t.app, "PUT", FORM, Some(&t.token), Some(patch)).await
}

async fn own_config(t: &TestApp, token: &str) -> (StatusCode, Value) {
    get(&t.seam, "/api/_host/config", Some(token)).await
}

#[tokio::test]
async fn the_form_is_worded_in_the_admins_language_and_holds_the_defaults() {
    let t = test_app();
    notes_installed(&t);

    let (status, form) = get(&t.app, FORM, Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(form["fields"][0]["label"], "Notes par titre");
    assert_eq!(form["fields"][0]["help"], "1 to 50");
    assert_eq!(form["fields"][0]["max"], 50);
    assert_eq!(form["fields"][1]["label"], "config.apiKey");
    assert_eq!(form["values"], json!({ "limit": 10 }));
    assert_eq!(form["secrets"], json!({ "apiKey": false }));
}

#[tokio::test]
async fn a_saved_secret_is_never_sent_back_only_that_it_is_set() {
    let t = test_app();
    notes_installed(&t);

    let (status, form) = save(&t, json!({ "limit": 25, "apiKey": "k-123" })).await;
    let (_, read) = get(&t.app, FORM, Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    for answer in [&form, &read] {
        assert_eq!(answer["values"], json!({ "limit": 25 }));
        assert_eq!(answer["secrets"], json!({ "apiKey": true }));
        assert!(!answer.to_string().contains("k-123"));
    }
}

#[tokio::test]
async fn a_save_naming_a_setting_the_module_does_not_declare_stores_nothing() {
    let t = test_app();
    notes_installed(&t);

    let (status, body) = save(&t, json!({ "limit": 5, "colour": "red" })).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], "admin.modulesSettingUnknown");
    assert_eq!(t.state.settings.get("com.example.notes/limit"), Value::Null);
}

#[tokio::test]
async fn a_value_its_setting_does_not_admit_is_refused() {
    let t = test_app();
    notes_installed(&t);

    let (above, body) = save(&t, json!({ "limit": 51 })).await;
    let (text, _) = save(&t, json!({ "limit": "12" })).await;

    assert_eq!(above, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], "admin.modulesSettingRefused");
    assert_eq!(text, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn only_an_account_that_manages_settings_reads_or_saves_the_form() {
    let t = test_app();
    notes_installed(&t);
    let (_, viewer) = seed_session(
        &t.state,
        "viewer@test.dev",
        "viewer",
        &[Permission::Playback],
    );

    let (read, _) = get(&t.app, FORM, Some(&viewer)).await;
    let (saved, _) = send(
        &t.app,
        "PUT",
        FORM,
        Some(&viewer),
        Some(json!({ "limit": 2 })),
    )
    .await;

    assert_eq!(read, StatusCode::FORBIDDEN);
    assert_eq!(saved, StatusCode::FORBIDDEN);
    assert_eq!(t.state.settings.get("com.example.notes/limit"), Value::Null);
}

#[tokio::test]
async fn a_module_that_is_not_installed_has_no_form() {
    let t = test_app();

    let (status, _) = get(&t.app, FORM, Some(&t.token)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_module_reads_its_defaults_then_what_the_admin_saved_secrets_included() {
    let t = test_app();
    let token = notes_installed(&t);

    let (status, before) = own_config(&t, &token).await;
    save(&t, json!({ "limit": 25, "apiKey": "k-123" })).await;
    let (_, after) = own_config(&t, &token).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(before, json!({ "limit": 10 }));
    assert_eq!(after, json!({ "limit": 25, "apiKey": "k-123" }));
}

#[tokio::test]
async fn a_module_reaches_its_own_values_and_no_other_modules() {
    let t = test_app();
    notes_installed(&t);
    save(&t, json!({ "apiKey": "k-123" })).await;
    let other = installed_module(&t, "com.example.other", "");

    let (_, own) = own_config(&t, &other).await;
    let (direct, _) = read_setting(&t, &other, "com.example.notes/apiKey").await;

    assert_eq!(own, json!({}));
    assert_eq!(direct, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_caller_that_no_module_token_names_reads_nothing() {
    let t = test_app();
    notes_installed(&t);

    let (fabric, _) = own_config(&t, "test-host-token").await;
    let (anonymous, _) = get(&t.seam, "/api/_host/config", None).await;

    assert_eq!(fabric, StatusCode::UNAUTHORIZED);
    assert_eq!(anonymous, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn uninstalling_a_module_removes_the_values_it_held() {
    let t = test_app();
    notes_installed(&t);
    save(&t, json!({ "limit": 25, "apiKey": "k-123" })).await;

    let (status, _) = send(
        &t.app,
        "DELETE",
        "/api/admin/store/com.example.notes",
        Some(&t.token),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(t.state.settings.get("com.example.notes/limit"), Value::Null);
    assert_eq!(
        t.state.settings.get("com.example.notes/apiKey"),
        Value::Null
    );
}
