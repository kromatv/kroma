use kroma::prelude::*;
use kroma::testing::{StubHost, TestApp};
use serde_json::json;

use crate::db::EMBEDDED_CLIENT_ID;
use crate::DownloadsModule;

fn app(permission: Permission) -> TestApp {
    let host = StubHost::with_core(kroma::db::testing::temp_pool("torrents-routes"));
    TestApp::with_host(DownloadsModule, host).signed_in(User::fixture().with(permission))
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
