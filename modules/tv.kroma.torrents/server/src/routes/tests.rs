use kroma::host::HostStorage as _;
use kroma::prelude::*;
use kroma::testing::{Fake, StubHost, TestApp};
use serde_json::json;

use crate::db::test_support::client;
use crate::db::{self, EMBEDDED_CLIENT_ID};
use crate::points::torrents::client::{method, Point as ClientPoint};
use crate::DownloadsModule;

mod reads;
mod retry;

fn host() -> StubHost {
    StubHost::with_core(kroma::db::testing::temp_pool("torrents-routes"))
}

fn signed_in(host: StubHost, permission: Permission) -> TestApp {
    TestApp::with_host(DownloadsModule, host).signed_in(User::fixture().with(permission))
}

fn app(permission: Permission) -> TestApp {
    signed_in(host(), permission)
}

async fn deluge(engine: Fake<ClientPoint>) -> TestApp {
    signed_in(
        engine.named("deluge").serve(host()).await,
        Permission::SettingsManage,
    )
}

async fn added_deluge(app: &TestApp) -> String {
    let body = json!({
        "kind": "deluge",
        "name": " NAS ",
        "url": " http://nas:8112 ",
        "password": "secret",
        "settings": { "label": "kroma", "unset": "" },
    });
    let view: serde_json::Value = app.post("/download-clients", body).await.expect(200).json();
    view["id"].as_str().unwrap().to_owned()
}

fn templates() -> serde_json::Value {
    json!({
        "movieFolder": "{Movie Title} ({Release Year})",
        "movieFile": "{Movie Title}",
        "seriesFolder": "{Series Title}",
        "seasonFolder": "Season {season:00}",
        "episodeFile": "{Series Title} S{season:00}E{episode:00}",
        "case": "lower",
    })
}

#[tokio::test]
async fn a_moderator_reads_the_limits_but_cannot_change_them() {
    let app = app(Permission::RequestsManage);

    let read = app.get("/downloads/limits").await;
    let saved = app.put("/downloads/limits", json!({ "downKbps": 1, "upKbps": 1, "maxActive": 1 })).await;

    assert_eq!(read.expect(200).json::<serde_json::Value>()["maxActive"], 0);
    assert_eq!(saved.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn saved_limits_are_held_to_the_ceilings() {
    let app = app(Permission::SettingsManage);
    let asked = json!({ "downKbps": 99_999_999, "upKbps": -5, "maxActive": 3 });

    let saved = app.put("/downloads/limits", asked).await;

    assert_eq!(
        saved.expect(200).json::<serde_json::Value>(),
        json!({ "downKbps": 10_000_000, "upKbps": 0, "maxActive": 3 })
    );
}

#[tokio::test]
async fn the_clients_are_listed_to_an_operator_only() {
    let operator = app(Permission::SettingsManage);
    let moderator = app(Permission::RequestsManage);

    let listed = operator.get("/download-clients").await;
    let refused = moderator.get("/download-clients").await;

    assert_eq!(listed.expect(200).json::<serde_json::Value>(), json!({ "clients": [] }));
    assert_eq!(refused.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_client_no_engine_module_answers_for_is_refused() {
    let app = app(Permission::SettingsManage);
    let client = json!({ "kind": "deluge", "url": "http://nas:8112" });

    let created = app.post("/download-clients", client).await;

    assert_eq!(created.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_embedded_engine_cannot_be_deleted() {
    let app = app(Permission::SettingsManage);

    let deleted = app.delete(&format!("/download-clients/{EMBEDDED_CLIENT_ID}")).await;

    assert_eq!(deleted.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_client_that_is_gone_is_not_found_by_any_call() {
    let app = app(Permission::SettingsManage);

    let updated = app.put("/download-clients/gone", json!({})).await;
    let deleted = app.delete("/download-clients/gone").await;
    let tested = app.post("/download-clients/gone/test", json!({})).await;

    assert_eq!(updated.status(), StatusCode::NOT_FOUND);
    assert_eq!(deleted.status(), StatusCode::NOT_FOUND);
    assert_eq!(tested.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn an_action_on_a_download_that_is_gone_is_not_found() {
    let app = app(Permission::RequestsManage);
    let link = json!({ "kind": "movie", "tmdbId": 603 });

    let paused = app.post("/downloads/gone/pause", json!({})).await;
    let retried = app.post("/downloads/gone/retry", json!({})).await;
    let read = app.get("/downloads/gone/contents").await;
    let linked = app.put("/downloads/gone/link", link).await;
    let removed = app.delete("/downloads/gone?deleteData=true").await;

    assert_eq!(paused.status(), StatusCode::NOT_FOUND);
    assert_eq!(retried.status(), StatusCode::NOT_FOUND);
    assert_eq!(read.status(), StatusCode::NOT_FOUND);
    assert_eq!(linked.status(), StatusCode::NOT_FOUND);
    assert_eq!(removed.status(), StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_bulk_action_counts_the_downloads_it_reached() {
    let app = app(Permission::SettingsManage);

    let paused = app.post("/downloads/pause-all", json!({})).await;

    assert_eq!(paused.expect(200).json::<serde_json::Value>(), json!({ "count": 0 }));
}

#[tokio::test]
async fn a_row_action_needs_a_downloads_permission() {
    let app = app(Permission::LibraryManage);

    let paused = app.post("/downloads/pause-all", json!({})).await;

    assert_eq!(paused.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_link_to_a_shape_no_row_has_is_unprocessable() {
    let app = app(Permission::RequestsManage);

    let show = app.put("/downloads/d1/link", json!({ "kind": "show", "tmdbId": 1 })).await;
    let seasonless = app.put("/downloads/d1/link", json!({ "kind": "season", "tmdbId": 1 })).await;

    assert_eq!(show.status(), StatusCode::UNPROCESSABLE_ENTITY);
    assert_eq!(seasonless.status(), StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn saved_naming_templates_are_stored_and_rendered() {
    let app = app(Permission::LibraryManage);

    app.put("/organize/naming", templates()).await.expect(204);
    let read = app.get("/organize/naming").await;

    let view: serde_json::Value = read.expect(200).json();
    assert_eq!(view["templates"]["case"], "lower");
    assert_eq!(app.host().setting_str("namingCase", ""), "lower");
}

#[tokio::test]
async fn a_sample_is_rendered_for_templates_not_yet_saved() {
    let app = app(Permission::LibraryManage);

    let sample = app.post("/organize/sample", templates()).await;

    let names: serde_json::Value = sample.expect(200).json();
    assert!(names["episode"].as_str().unwrap().contains("s01e"));
}

#[tokio::test]
async fn the_rename_tool_needs_the_library_permission() {
    let librarian = app(Permission::LibraryManage);
    let operator = app(Permission::SettingsManage);

    let previewed = librarian.get("/organize/preview").await;
    let applied = librarian.post("/organize/apply", json!({})).await;
    let refused = operator.get("/organize/preview").await;

    assert_eq!(previewed.status(), StatusCode::OK);
    assert_eq!(applied.status(), StatusCode::OK);
    assert_eq!(refused.status(), StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_client_an_engine_module_answers_for_is_added_with_its_secrets_hidden() {
    let app = deluge(Fake::new()).await;

    let id = added_deluge(&app).await;

    let listed: serde_json::Value = app.get("/download-clients").await.expect(200).json();
    let view = &listed["clients"][0];
    assert_eq!(view["id"], json!(id));
    assert_eq!(
        (&view["name"], &view["url"]),
        (&json!("NAS"), &json!("http://nas:8112"))
    );
    assert_eq!(
        (&view["hasPassword"], &view["configuredSettings"]),
        (&json!(true), &json!(["label"]))
    );
    assert!(view.get("password").is_none());
}

#[tokio::test]
async fn a_client_without_an_address_is_refused() {
    let app = deluge(Fake::new()).await;

    let created = app
        .post("/download-clients", json!({ "kind": "deluge", "url": " " }))
        .await;

    assert_eq!(created.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn an_edited_client_reads_back_its_new_name_and_keeps_its_password() {
    let app = deluge(Fake::new()).await;
    let id = added_deluge(&app).await;

    let updated = app
        .put(
            &format!("/download-clients/{id}"),
            json!({ "name": "Seedbox", "password": "" }),
        )
        .await;

    let view: serde_json::Value = updated.expect(200).json();
    assert_eq!(
        (&view["name"], &view["hasPassword"]),
        (&json!("Seedbox"), &json!(true))
    );
}

#[tokio::test]
async fn a_client_test_reports_the_version_its_engine_answered() {
    let app = deluge(Fake::new().answers::<method::Test>(|_| Ok("2.1.1".into()))).await;
    let id = added_deluge(&app).await;

    let tested = app
        .post(&format!("/download-clients/{id}/test"), json!({}))
        .await;

    let result: serde_json::Value = tested.expect(200).json();
    assert_eq!(
        (&result["ok"], &result["version"]),
        (&json!(true), &json!("2.1.1"))
    );
}

#[tokio::test]
async fn a_client_test_says_why_its_engine_did_not_answer() {
    let app = deluge(Fake::new()).await;
    let id = added_deluge(&app).await;

    let tested = app
        .post(&format!("/download-clients/{id}/test"), json!({}))
        .await;

    let result: serde_json::Value = tested.expect(200).json();
    assert_eq!(result["ok"], false);
    assert!(result["error"].is_string());
}

#[tokio::test]
async fn the_embedded_engine_is_switched_off_and_on_from_its_row() {
    let held = host().with_setting("vpnKillSwitch", json!(true));
    let app = signed_in(held, Permission::SettingsManage);
    db::insert_download_client(app.host().store(), &client(EMBEDDED_CLIENT_ID, 0, true, 1))
        .unwrap();
    let embedded = format!("/download-clients/{EMBEDDED_CLIENT_ID}");

    let off = app.put(&embedded, json!({ "enabled": false })).await;
    let on = app.put(&embedded, json!({ "enabled": true })).await;
    let renamed = app.put(&embedded, json!({ "name": "Built in" })).await;

    assert_eq!(
        off.expect(200).json::<serde_json::Value>()["enabled"],
        false
    );
    assert_eq!(on.expect(200).json::<serde_json::Value>()["enabled"], true);
    assert_eq!(
        renamed.expect(200).json::<serde_json::Value>()["name"],
        "Built in"
    );
}

async fn folders_of(app: &TestApp) -> serde_json::Value {
    let listed: serde_json::Value = app.get("/download-clients").await.expect(200).json();
    listed["clients"][0]["folders"].clone()
}

#[tokio::test]
async fn a_client_keeps_its_folder_mapping_until_it_is_cleared() {
    let app = deluge(Fake::new()).await;
    let id = added_deluge(&app).await;
    let path = format!("/download-clients/{id}");
    let none = json!({ "remote": "", "local": "" });
    let mapped = json!({ "remote": "/data", "local": "/media" });

    let added = folders_of(&app).await;
    app.put(&path, json!({ "folders": { "remote": " /data ", "local": " /media " } })).await.expect(200);
    let saved = folders_of(&app).await;
    app.put(&path, json!({ "name": "Seedbox" })).await.expect(200);
    let kept = folders_of(&app).await;
    app.put(&path, json!({ "folders": none })).await.expect(200);
    let cleared = folders_of(&app).await;

    assert_eq!([added, saved, kept, cleared], [none.clone(), mapped.clone(), mapped, none]);
}

#[tokio::test]
async fn a_folder_mapped_on_one_side_only_is_refused() {
    let app = deluge(Fake::new()).await;
    let id = added_deluge(&app).await;
    let half = json!({ "remote": "/data", "local": " " });

    let created = app
        .post("/download-clients", json!({ "kind": "deluge", "url": "http://nas", "folders": half }))
        .await;
    let updated = app
        .put(&format!("/download-clients/{id}"), json!({ "folders": half }))
        .await;

    assert_eq!(created.status(), StatusCode::BAD_REQUEST);
    assert_eq!(updated.status(), StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_client_is_added_with_its_folder_mapping() {
    let app = deluge(Fake::new()).await;
    let folders = json!({ "remote": "/data", "local": "/media" });

    app.post("/download-clients", json!({ "kind": "deluge", "url": "http://nas", "folders": folders }))
        .await
        .expect(200);

    assert_eq!(folders_of(&app).await, folders);
}
