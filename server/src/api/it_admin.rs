//! Integration tests for the admin console endpoints (`src/api/admin/*`), driven
//! with an all-permissions owner. Covers the capability guards plus the
//! dashboard reads and a couple of clean mutations (no background scan / network).

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{demo_library_ids, seed_library, store_settings, test_app};
use crate::db;

#[tokio::test]
async fn admin_users_requires_authentication() {
    let t = test_app();
    let (status, _) = t.signed_out().get("/api/admin/users").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn admin_users_forbids_a_non_admin() {
    let t = test_app();
    let (_, member) = t.member("viewer");
    let (status, _) = t.signed_in(&member).get("/api/admin/users").await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_module_admin_route_is_out_of_reach_without_an_admin_session() {
    let t = test_app();
    let (_, member) = t.member("member");

    let (anonymous, _) = t
        .signed_out()
        .get("/api/admin/m/tv.kroma.torrents/clients")
        .await;
    let (non_admin, _) = t
        .signed_in(&member)
        .get("/api/admin/m/tv.kroma.torrents/clients")
        .await;

    assert_eq!(anonymous, StatusCode::UNAUTHORIZED);
    assert_eq!(non_admin, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn server_info_reports_identity_for_an_admin() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/admin/server").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["name"].is_string());
    assert!(body["version"].is_string());
    assert_eq!(body["online"], json!(true));
}

#[tokio::test]
async fn admin_users_lists_the_owner() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/admin/users").await;
    assert_eq!(status, StatusCode::OK);
    let users = body["users"].as_array().expect("users array");
    assert!(users.iter().any(|u| u["id"] == json!(t.user_id)));
    assert!(body["libraryCount"].is_number());
}

#[tokio::test]
async fn stats_overview_counts_the_demo_catalogue() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/admin/stats/overview").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"], json!(10));
    assert_eq!(body["shows"], json!(2));
    assert_eq!(body["libraries"], json!(2));
    assert_eq!(body["users"], json!(1));
}

#[tokio::test]
async fn storage_reports_volumes_and_cache() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/admin/storage").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["volumes"].is_array());
    assert!(body["cache"].is_object());
    assert!(body["cache"]["bytes"].is_number());
}

#[tokio::test]
async fn storage_says_when_the_images_are_still_being_measured() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/admin/storage").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["cache"]["imagesMeasured"], json!(false));
    assert_eq!(body["cache"]["imagesCount"], json!(0));
}

#[tokio::test]
async fn storage_adds_the_images_last_measured_to_the_transcodes() {
    let t = test_app();
    let data = &t.state.config.data_dir;
    std::fs::create_dir_all(data.join("hls")).unwrap();
    std::fs::create_dir_all(data.join("images")).unwrap();
    std::fs::write(data.join("hls/seg.ts"), b"abcd").unwrap();
    std::fs::write(data.join("images/a.webp"), b"xy").unwrap();
    t.state.image_cache.measure();

    let (_, body) = t.owner().get("/api/admin/storage").await;

    assert_eq!(body["cache"]["imagesMeasured"], json!(true));
    assert_eq!(body["cache"]["imagesCount"], json!(1));
    assert_eq!(body["cache"]["imagesBytes"], json!(2));
    assert_eq!(body["cache"]["transcodeBytes"], json!(4));
    assert_eq!(body["cache"]["bytes"], json!(6));
}

#[tokio::test]
async fn settings_view_returns_grouped_schema() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/admin/settings?view=general").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["view"], json!("general"));
    assert!(body["groups"].is_array());
}

#[tokio::test]
async fn settings_put_persists_a_known_key() {
    let t = test_app();
    let (status, body) = t
        .owner()
        .put(
            "/api/admin/settings",
            json!({ "serverName": "Ma Kroma", "hwDevice": "Auto" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    let updated = body["updated"].as_array().expect("updated array");
    for key in ["serverName", "hwDevice"] {
        assert!(updated.contains(&json!(key)), "{body}");
    }

    let (_, info) = t.owner().get("/api/admin/server").await;
    assert_eq!(info["name"], json!("Ma Kroma"));
}

#[tokio::test]
async fn the_settings_page_names_the_statistics_identifier_from_the_first_boot() {
    let t = test_app();

    let (_, view) = t.owner().get("/api/admin/settings?view=general").await;

    assert!(
        row_exists(&view, "statsId"),
        "the identifier an operator quotes to have their row erased has to be visible \
         from the moment the server is reporting, which is its first start"
    );

    let (status, _) = t
        .owner()
        .put("/api/admin/settings", json!({ "anonStats": false }))
        .await;

    assert_eq!(status, StatusCode::OK);
    let (_, after) = t.owner().get("/api/admin/settings?view=general").await;
    assert!(
        row_exists(&after, "statsId"),
        "switching off stops the sending; it does not erase the row already written, \
         which is what /v1/forget is for"
    );
}

fn row_exists(view: &serde_json::Value, key: &str) -> bool {
    view["groups"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|g| g["rows"].as_array())
        .flatten()
        .any(|r| r["key"] == json!(key))
}

#[tokio::test]
async fn settings_put_ignores_an_unknown_key() {
    let t = test_app();
    let (status, body) = t
        .owner()
        .put("/api/admin/settings", json!({ "totallyMadeUp": 1 }))
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["updated"], json!([]));
}

#[tokio::test]
async fn admin_libraries_lists_a_seeded_definition() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/admin/libraries").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["libraries"].as_array().map(Vec::len), Some(0));

    let id = seed_library(&t.state, "Mes Films");
    let (status, body) = t.owner().get("/api/admin/libraries").await;
    assert_eq!(status, StatusCode::OK);
    let libs = body["libraries"].as_array().expect("libraries array");
    assert_eq!(libs.len(), 1);
    assert_eq!(libs[0]["id"], json!(id));
    assert_eq!(libs[0]["name"], json!("Mes Films"));
}

#[tokio::test]
async fn each_library_counts_its_own_titles_and_a_scan_says_it_started() {
    let t = test_app();
    let (films, shows) = demo_library_ids();
    let kept = json!([
        { "id": films, "name": "Films", "kind": "movies", "folders": ["/films"], "autoScan": true },
        { "id": shows, "name": "Shows", "kind": "shows", "folders": ["/shows"], "autoScan": true },
    ]);
    store_settings(&t, &[("libraries", kept)]);
    let held = db::library_stats(&t.state.db).unwrap();
    let titles = |id: &str| held.iter().find(|stat| stat.id == id).unwrap().item_count;

    let (_, body) = t.owner().get("/api/admin/libraries").await;
    let scan = format!("/api/admin/libraries/{films}/scan");
    let (_, scanned) = t.owner().post(&scan, None).await;

    assert_ne!(titles(&films), titles(&shows));
    assert_eq!(body["libraries"][0]["itemCount"], titles(&films));
    assert_eq!(body["libraries"][1]["itemCount"], titles(&shows));
    assert_eq!(scanned, json!({ "started": true }));
}

#[tokio::test]
async fn the_demo_libraries_go_when_somebody_adds_a_library_of_their_own() {
    let t = test_app();
    let (movies, _) = crate::services::demo::media::roots(&t.state.config.data_dir);
    std::fs::create_dir_all(&movies).unwrap();
    let (_, before) = t.owner().get("/api/admin/libraries").await;

    let (status, _) = t
        .owner()
        .post(
            "/api/admin/libraries",
            json!({ "name": "Films", "folders": ["/media/films"] }),
        )
        .await;

    let (_, after) = t.owner().get("/api/admin/libraries").await;
    let names = |body: &serde_json::Value| -> Vec<String> {
        body["libraries"]
            .as_array()
            .unwrap()
            .iter()
            .map(|library| library["name"].as_str().unwrap().to_string())
            .collect()
    };
    assert_eq!(status, StatusCode::OK);
    assert_eq!(before["libraries"][0]["demo"], json!(true));
    assert_eq!(names(&after), ["Films"]);
    assert!(after["libraries"][0].get("demo").is_none());
}

#[tokio::test]
async fn admin_library_patch_toggles_auto_scan() {
    let t = test_app();
    let id = seed_library(&t.state, "Séries");
    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/libraries/{id}"),
            json!({ "autoScan": false }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, body) = t.owner().get("/api/admin/libraries").await;
    let lib = &body["libraries"].as_array().unwrap()[0];
    assert_eq!(lib["autoScan"], json!(false));

    let (status, _) = t
        .owner()
        .patch("/api/admin/libraries/ghost", json!({ "autoScan": true }))
        .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn admin_user_patch_renames_a_member() {
    let t = test_app();
    let (member_id, _) = t.member("bob");

    let (status, _) = t
        .owner()
        .patch(
            &format!("/api/admin/users/{member_id}"),
            json!({ "username": "Bobby" }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, body) = t.owner().get("/api/admin/users").await;
    let member = body["users"]
        .as_array()
        .unwrap()
        .iter()
        .find(|u| u["id"] == json!(member_id))
        .expect("member present");
    assert_eq!(member["username"], json!("Bobby"));
}

#[tokio::test]
async fn admin_user_delete_rejects_removing_the_last_owner() {
    let t = test_app();
    let (status, _) = t
        .owner()
        .delete(&format!("/api/admin/users/{}", t.user_id))
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_smtp_probe_refuses_while_email_is_switched_off() {
    let t = test_app();

    let (status, body) = t.owner().post("/api/admin/settings/smtp-test", None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(!body["error"].as_str().unwrap_or_default().is_empty());
}

#[tokio::test]
async fn the_smtp_probe_reports_the_transport_s_own_words_when_the_dial_fails() {
    let t = test_app();
    store_settings(
        &t,
        &[
            ("smtpEnabled", json!(true)),
            ("smtpHost", json!("127.0.0.1")),
            ("smtpPort", json!(1)),
            ("smtpFrom", json!("kroma@test.dev")),
        ],
    );

    let (status, body) = t.owner().post("/api/admin/settings/smtp-test", None).await;
    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert!(!body["error"].as_str().unwrap_or_default().is_empty());
}

#[tokio::test]
async fn the_smtp_probe_refuses_once_the_owner_chose_another_delivery() {
    let t = test_app();
    store_settings(
        &t,
        &[
            ("smtpEnabled", json!(true)),
            ("emailDelivery", json!("manual")),
        ],
    );

    let (status, _) = t.owner().post("/api/admin/settings/smtp-test", None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_relay_probe_needs_the_relay_chosen_and_a_public_address() {
    let t = test_app();

    let (status, body) = t.owner().post("/api/admin/settings/relay-test", None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let reason = body["error"].as_str().unwrap_or_default();
    assert!(
        !reason.is_empty() && !reason.starts_with("admin."),
        "{reason}"
    );

    store_settings(&t, &[("emailDelivery", json!("relay"))]);
    let (status, body) = t.owner().post("/api/admin/settings/relay-test", None).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    let reason = body["error"].as_str().unwrap_or_default();
    assert!(
        !reason.is_empty() && !reason.starts_with("admin."),
        "{reason}"
    );
}

#[tokio::test]
async fn the_smtp_probe_is_closed_to_a_member_who_cannot_manage_settings() {
    let t = test_app();
    let (_, viewer) = t.member("ray");

    let (status, _) = t
        .signed_in(&viewer)
        .post("/api/admin/settings/smtp-test", None)
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}
