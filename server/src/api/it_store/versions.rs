use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{
    get, installed_module, point_store_at, registry_serving, send, store_row, test_app, text,
    TestApp,
};

fn version(server: &str, file: &str) -> Value {
    json!({
        "schemaVersion": 3,
        "engines": { "server": server },
        "artifacts": [{ "target": null, "url": format!("https://x/{file}.kmod"), "size": 3, "sha256": "aa" }],
    })
}

fn newest() -> Value {
    json!({
        "schemaVersion": 3, "id": "tv.kroma.vpn", "name": "VPN", "version": "2.0.0",
        "engines": { "server": ">=999.0.0" },
        "artifacts": [{ "target": null, "url": "https://x/2.kmod", "size": 3, "sha256": "aa" }],
    })
}

async fn spawn_registry(index: Value, record: Option<Value>) -> String {
    let records: Vec<(&str, Value)> = record.into_iter().map(|r| ("tv.kroma.vpn", r)).collect();
    registry_serving(index, &records).await
}

fn record() -> Value {
    json!({
        "apiVersion": 1, "id": "tv.kroma.vpn", "name": "VPN", "latest": "2.0.0",
        "versions": {
            "2.0.0": version(">=999.0.0", "2"),
            "1.4.0": version(">=0.0.1", "1.4"),
            "1.3.0": version(">=0.0.1", "1.3"),
        },
    })
}

#[tokio::test]
async fn the_store_offers_the_newest_version_this_server_runs() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), Some(record())).await);

    let row = store_row(&t).await;

    assert_eq!(row["version"], json!("1.4.0"));
    assert_eq!(row["compatible"], json!(true));
    assert_eq!(row["url"], json!("https://x/1.4.kmod"));
}

#[tokio::test]
async fn the_store_names_the_newest_version_and_what_it_needs() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), Some(record())).await);

    let row = store_row(&t).await;

    assert_eq!(row["newest"]["version"], json!("2.0.0"));
    assert_eq!(row["newest"]["refusal"]["kind"], json!("engine"));
    assert_eq!(row["newest"]["refusal"]["range"], json!(">=999.0.0"));
}

#[tokio::test]
async fn the_store_keeps_refusing_the_newest_when_the_registry_has_no_record() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), None).await);

    let row = store_row(&t).await;

    assert_eq!(row["version"], json!("2.0.0"));
    assert_eq!(row["compatible"], json!(false));
    assert!(row["newest"].is_null());
}

#[tokio::test]
async fn an_install_plan_takes_the_version_this_server_runs() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), Some(record())).await);

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "id": "tv.kroma.vpn" })),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["modules"][0]["version"], json!("1.4.0"));
    assert_eq!(body["held"], json!(false));
}

#[tokio::test]
async fn a_dependant_whose_range_misses_the_runnable_version_is_refused_naming_both() {
    let t = test_app();
    let app = json!({
        "schemaVersion": 3, "id": "tv.kroma.app", "name": "App", "version": "1.0.0",
        "dependencies": { "tv.kroma.vpn": "^2.0.0" },
        "artifacts": [{ "target": null, "url": "https://x/app.kmod", "size": 3, "sha256": "aa" }],
    });
    point_store_at(
        &t,
        &spawn_registry(json!([newest(), app]), Some(record())).await,
    );

    let (status, message) = text(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "id": "tv.kroma.app" })),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        message,
        "'tv.kroma.app' needs tv.kroma.vpn@^2.0.0 but the newest version this server runs is 1.4.0"
    );
}

const VPN: &str = "tv.kroma.vpn";

async fn versions(t: &TestApp) -> Value {
    let uri = "/api/admin/store/tv.kroma.vpn/versions";
    let (status, body) = get(&t.app, uri, Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK, "{body}");
    body
}

async fn plan(t: &TestApp, version: &str) -> (StatusCode, String) {
    text(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "id": VPN, "version": version })),
    )
    .await
}

fn dated_record() -> Value {
    let mut record = record();
    record["versions"]["1.3.0"]["releasedAt"] = json!("2026-11-02T08:00:00Z");
    record
}

#[tokio::test]
async fn every_version_is_listed_with_its_date_and_what_this_server_makes_of_it() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), Some(dated_record())).await);

    let body = versions(&t).await;

    let rows = body["versions"].as_array().unwrap();
    let said: Vec<_> = rows.iter().map(|v| (&v["version"], &v["compatible"])).collect();
    assert_eq!(
        json!(said),
        json!([["2.0.0", false], ["1.4.0", true], ["1.3.0", true]])
    );
    assert_eq!(rows[0]["refusal"]["kind"], json!("engine"));
    assert_eq!(
        rows[2],
        json!({
            "version": "1.3.0", "releasedAt": "2026-11-02T08:00:00Z", "size": 3,
            "compatible": true, "reason": null, "refusal": null,
        })
    );
}

#[tokio::test]
async fn a_registry_with_no_record_lists_the_one_version_it_offers() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), None).await);

    let body = versions(&t).await;

    assert_eq!(body["versions"].as_array().unwrap().len(), 1);
    assert_eq!(body["versions"][0]["version"], json!("2.0.0"));
}

#[tokio::test]
async fn a_version_another_module_cannot_work_with_names_that_module() {
    let t = test_app();
    installed_module(&t, VPN, "");
    installed_module(
        &t,
        "tv.kroma.app",
        r#", "dependencies": { "tv.kroma.vpn": "^1.4.0" }"#,
    );
    point_store_at(&t, &spawn_registry(json!([newest()]), Some(record())).await);

    let body = versions(&t).await;
    let (status, message) = plan(&t, "1.3.0").await;

    let refusal = &body["versions"][2]["refusal"];
    assert_eq!(refusal["kind"], json!("needed"), "{body}");
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(
        message.starts_with("'tv.kroma.vpn' 1.3.0 is not the version"),
        "{message}"
    );
}

#[tokio::test]
async fn the_versions_of_a_module_no_registry_lists_cannot_be_read() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([]), None).await);

    let uri = "/api/admin/store/tv.kroma.vpn/versions";
    let (status, message) = text(&t.app, "GET", uri, Some(&t.token), None).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(message, "'tv.kroma.vpn' is not in any registry");
}

#[tokio::test]
async fn a_plan_for_an_earlier_version_takes_that_one_and_keeps_it() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), Some(record())).await);

    let (_, earlier) = plan(&t, "1.3.0").await;
    let (_, offered) = plan(&t, "1.4.0").await;

    let read = |body: &str| {
        let body: Value = serde_json::from_str(body).unwrap();
        json!([body["modules"][0]["version"], body["held"]])
    };
    assert_eq!(read(&earlier), json!(["1.3.0", true]));
    assert_eq!(read(&offered), json!(["1.4.0", false]));
}

#[tokio::test]
async fn a_version_this_server_does_not_run_or_nobody_serves_is_refused() {
    let t = test_app();
    point_store_at(&t, &spawn_registry(json!([newest()]), Some(record())).await);

    let (too_new, needs) = plan(&t, "2.0.0").await;
    let (gone, absent) = plan(&t, "1.2.0").await;

    assert_eq!([too_new, gone], [StatusCode::BAD_REQUEST; 2]);
    assert!(needs.contains(">=999.0.0"), "{needs}");
    assert_eq!(absent, "the registry no longer serves 'tv.kroma.vpn' 1.2.0");
}
