use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{store_settings, stub_service, test_app, test_app_with_releases};
use crate::services::updates::STATUS_KEY;

#[tokio::test]
async fn a_server_that_never_checked_says_so_and_offers_nothing() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/admin/updates").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["channel"], json!("Stable"));
    assert_eq!(body["available"], json!(false));
    assert!(body["latest"].is_null());
    assert!(body["checkedAt"].is_null());
}

#[tokio::test]
async fn a_stored_newer_release_is_offered_on_its_channel() {
    let t = test_app();
    t.state
        .settings
        .set_internal(
            &t.state.db,
            STATUS_KEY,
            json!({
                "channel": "Stable",
                "latest": { "version": "999.0.0", "build": null, "url": "https://x", "publishedAt": null },
                "checkedAt": "2026-10-20T10:00:00Z",
                "error": null,
            }),
        )
        .unwrap();

    let (_, body) = t.owner().get("/api/admin/updates").await;

    assert_eq!(body["available"], json!(true));
    assert_eq!(body["latest"]["version"], json!("999.0.0"));
    assert_eq!(body["checkedAt"], json!("2026-10-20T10:00:00Z"));
}

#[tokio::test]
async fn a_member_cannot_read_or_run_the_check() {
    let t = test_app();
    let ana = t.member("ana").1;

    let (read, _) = t.signed_in(&ana).get("/api/admin/updates").await;
    let (run, _) = t
        .signed_in(&ana)
        .post("/api/admin/updates/check", None)
        .await;

    assert_eq!(read, StatusCode::FORBIDDEN);
    assert_eq!(run, StatusCode::FORBIDDEN);
    let (install, _) = t
        .signed_in(&ana)
        .post(
            "/api/admin/updates/install",
            json!({"channel":"Stable", "version":"999.0.0", "build":1}),
        )
        .await;
    assert_eq!(install, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn an_install_without_a_host_updater_explains_the_conflict() {
    let t = test_app();
    let (status, body) = t
        .owner()
        .post(
            "/api/admin/updates/install",
            json!({"channel":"Stable", "version":"999.0.0", "build":1}),
        )
        .await;
    assert_eq!(status, StatusCode::CONFLICT);
    assert!(body["error"].as_str().unwrap().contains("host updater"));
}

async fn spawn_feed() -> String {
    let release = json!({
        "tag_name": "v999.0.0",
        "html_url": "https://github.com/kromatv/kroma/releases/tag/v999.0.0",
        "assets": [],
    });
    let app = axum::Router::new().route(
        "/latest",
        axum::routing::get(move || {
            let release = release.clone();
            async move { axum::Json(release) }
        }),
    );
    stub_service(app).await
}

#[tokio::test]
async fn an_owner_can_ask_the_feed_now() {
    let t = test_app_with_releases(&spawn_feed().await);

    let (status, body) = t.owner().post("/api/admin/updates/check", None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["latest"]["version"], json!("999.0.0"));
    assert_eq!(body["available"], json!(true));
}

#[tokio::test]
async fn changing_the_channel_checks_the_new_one() {
    let t = test_app();

    let (status, _) = t
        .owner()
        .put("/api/admin/settings", json!({ "updateChannel": "Canary" }))
        .await;

    assert_eq!(status, StatusCode::OK);
    let mut checked = None;
    for _ in 0..50 {
        let (_, body) = t.owner().get("/api/admin/updates").await;
        if !body["checkedAt"].is_null() {
            checked = Some(body);
            break;
        }
        tokio::time::sleep(std::time::Duration::from_millis(100)).await;
    }
    let body = checked.expect("a check ran after the channel changed");
    assert_eq!(body["channel"], json!("Canary"));
    assert!(body["error"].is_string());
}

#[tokio::test]
async fn a_server_told_not_to_check_does_not_check_a_new_channel() {
    let t = test_app();
    let changed = json!({ "autoUpdate": false, "updateChannel": "Canary" });

    t.owner().put("/api/admin/settings", changed).await;
    tokio::time::sleep(std::time::Duration::from_millis(200)).await;

    let (_, body) = t.owner().get("/api/admin/updates").await;
    assert!(body["checkedAt"].is_null());
}

#[tokio::test]
async fn health_names_the_channel_a_desktop_app_should_follow() {
    let t = test_app();
    store_settings(&t, &[("updateChannel", json!("Canary"))]);

    let (_, body) = t.signed_out().get("/api/health").await;

    assert_eq!(body["updateChannel"], json!("Canary"));
}

#[tokio::test]
async fn automatic_installation_enables_checks_and_disabling_checks_revokes_it() {
    let t = test_app();
    let (code, _) = t
        .owner()
        .put("/api/admin/settings", json!({"autoInstallUpdates": true}))
        .await;
    assert_eq!(code, StatusCode::OK);
    let (_, body) = t.owner().get("/api/admin/updates").await;
    assert_eq!(body["autoInstall"], json!(true));
    assert_eq!(body["auto"], json!(true));
    t.owner()
        .put("/api/admin/settings", json!({"autoUpdate": false}))
        .await;
    let (_, body) = t.owner().get("/api/admin/updates").await;
    assert_eq!(body["autoInstall"], json!(false));
}
