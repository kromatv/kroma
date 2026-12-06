//! Integration tests for the admin dashboard reads + clean settings mutations
//! that don't touch the network or kick a background job: metrics, live-session
//! terminate, analytics (`admin/stats.rs`), the storage/settings guards
//! (`admin/storage.rs`, `admin/settings.rs`), and the module-store catalog
//! (`admin/store/*`) driven against a deliberately-unreachable local registry.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{get, seed_session, send, test_app, text};
use crate::model::{Permission, PlayRecord};

fn member(t: &crate::api::test_support::TestApp, tag: &str) -> String {
    let (_id, token) = seed_session(
        &t.state,
        &format!("{tag}@test.dev"),
        tag,
        &[Permission::Playback],
    );
    token
}

#[tokio::test]
async fn metrics_snapshot_is_admin_only() {
    let t = test_app();
    let (status, body) = get(&t.app, "/api/admin/metrics", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(body.is_object());

    let m = member(&t, "metrics-member");
    let (status, _) = get(&t.app, "/api/admin/metrics", Some(&m)).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn terminate_session_is_idempotent_for_an_unknown_id() {
    let t = test_app();
    // No such live session -> still a clean ack (the client should stop anyway).
    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/sessions/ghost/stop",
        Some(&t.token),
        Some(json!({ "message": "Session terminée par l'administrateur" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["ok"], json!(true));

    let m = member(&t, "terminate-member");
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/sessions/ghost/stop",
        Some(&m),
        Some(json!({})),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn stats_top_users_and_history_return_their_shapes() {
    let t = test_app();

    let (status, top) = get(&t.app, "/api/admin/stats/top-users?days=7", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    let owner = &top["users"][0];
    assert!(owner["userId"].is_string(), "{top}");
    assert_eq!(owner["byKind"]["movie"], json!(0));
    assert_eq!(owner["byKind"]["tv"], json!(0));

    let (status, hist) = get(&t.app, "/api/admin/stats/history?days=28", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    // 28 days -> at least one weekly bucket; totals default to zero with no history.
    assert!(hist["buckets"]
        .as_array()
        .map(|b| !b.is_empty())
        .unwrap_or(false));
    assert_eq!(hist["totalFilmsMs"], json!(0));
    assert_eq!(hist["totalTvMs"], json!(0));
}

#[tokio::test]
async fn the_watch_log_is_the_owners_to_read_and_a_member_gets_only_their_own() {
    let t = test_app();
    let (member_id, member_token) = seed_session(
        &t.state,
        "log-member@test.dev",
        "log-member",
        &[Permission::Playback],
    );

    let (status, page) = get(&t.app, "/api/admin/stats/plays", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(page["plays"].is_array());
    assert!(page["total"].is_number());

    let (status, _) = get(&t.app, "/api/admin/stats/plays", Some(&member_token)).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = get(
        &t.app,
        &format!("/api/admin/stats/plays?user={member_id}"),
        Some(&member_token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = get(
        &t.app,
        "/api/admin/stats/plays?user=somebody-else",
        Some(&member_token),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_column_the_table_does_not_have_cannot_order_it() {
    let t = test_app();

    let (status, _) = get(
        &t.app,
        "/api/admin/stats/plays?sort=endedAt:asc",
        Some(&t.token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    for sort in ["rowid:asc", "endedAt:sideways", "title%3B%20DROP"] {
        let (status, _) = get(
            &t.app,
            &format!("/api/admin/stats/plays?sort={sort}"),
            Some(&t.token),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{sort}");
    }
}

#[tokio::test]
async fn every_kind_gets_a_most_watched_column_and_a_filter_the_log_can_answer() {
    let t = test_app();

    let (status, panel) = get(&t.app, "/api/admin/stats/most-watched", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        panel["columns"]
            .as_array()
            .unwrap()
            .iter()
            .map(|c| c["kind"].as_str().unwrap())
            .collect::<Vec<_>>(),
        ["movie", "tv"]
    );

    let (status, filter) = get(&t.app, "/api/admin/stats/libraries", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(filter["libraries"].is_array());
}

#[tokio::test]
async fn a_most_watched_column_stops_at_twenty_entries() {
    let t = test_app();
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    for at in 0..25 {
        crate::db::record_play(
            &t.state.db,
            &PlayRecord {
                user_id: Some("u1".into()),
                username: Some("alice".into()),
                item_id: Some(format!("film-{at}")),
                kind: "movie".into(),
                title: format!("Film {at}"),
                started_at: now - 60,
                ended_at: now,
                watched_ms: 60_000,
                ..Default::default()
            },
        )
        .unwrap();
    }

    let (status, panel) = get(&t.app, "/api/admin/stats/most-watched", Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(panel["columns"][0]["entries"].as_array().unwrap().len(), 20);
}

#[tokio::test]
async fn a_kind_the_server_does_not_hold_is_refused_rather_than_ignored() {
    let t = test_app();

    let (status, _) = get(&t.app, "/api/admin/stats/history?kind=tv", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);

    let (status, _) = get(
        &t.app,
        "/api/admin/stats/history?kind=cassette",
        Some(&t.token),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn stats_are_admin_only() {
    let t = test_app();
    let m = member(&t, "stats-member");
    for uri in [
        "/api/admin/stats/top-users",
        "/api/admin/stats/history",
        "/api/admin/stats/most-watched",
        "/api/admin/stats/libraries",
        "/api/admin/stats/overview",
    ] {
        let (status, _) = get(&t.app, uri, Some(&m)).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{uri} should be admin-only");
    }
}

#[tokio::test]
async fn cache_clear_requires_settings_manage() {
    let t = test_app();
    // Guard fires before any filesystem/job work, so this never wipes a cache.
    let m = member(&t, "cache-member");
    let (status, _) = send(&t.app, "POST", "/api/admin/cache/clear", Some(&m), None).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn cache_clear_wipes_the_transcode_and_image_dirs() {
    let t = test_app();
    let data = t.state.config.data_dir.clone();
    // Seed a file + a nested sub-directory in the caches so clear_dir exercises
    // both the file-remove and recursive-dir-remove branches.
    let hls = data.join("hls");
    std::fs::create_dir_all(hls.join("sub")).unwrap();
    std::fs::write(hls.join("seg.ts"), b"abcd").unwrap();
    let images = data.join("images");
    std::fs::create_dir_all(&images).unwrap();
    std::fs::write(images.join("a.webp"), b"xy").unwrap();

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/cache/clear",
        Some(&t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        body["freedBytes"].as_u64().unwrap_or(0) >= 6,
        "freed the seeded bytes"
    );
    // The dirs are emptied (kept) rather than removed.
    assert!(!hls.join("seg.ts").exists());
    assert!(!hls.join("sub").exists());
    assert!(!images.join("a.webp").exists());
}

#[tokio::test]
async fn reset_metadata_reports_cleared_counts_and_is_gated() {
    let t = test_app();

    // A settings-only member is refused before any DB work.
    let m = member(&t, "reset-member");
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/cache/reset-metadata",
        Some(&m),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);

    // The owner clears all resolved metadata; the demo has none, so counts are 0.
    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/cache/reset-metadata",
        Some(&t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"], json!(0));
    assert_eq!(body["shows"], json!(0));
}

#[tokio::test]
async fn settings_read_and_write_require_settings_manage() {
    let t = test_app();
    let m = member(&t, "settings-member");
    let (status, _) = get(&t.app, "/api/admin/settings?view=general", Some(&m)).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = send(
        &t.app,
        "PUT",
        "/api/admin/settings",
        Some(&m),
        Some(json!({ "serverName": "x" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn settings_put_persists_live_reconfig_keys() {
    let t = test_app();

    // transcodeCacheLimit takes the HLS-budget refresh branch.
    let (status, body) = send(
        &t.app,
        "PUT",
        "/api/admin/settings",
        Some(&t.token),
        Some(json!({ "transcodeCacheLimit": "10 Go" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["updated"]
        .as_array()
        .unwrap()
        .iter()
        .any(|k| k == "transcodeCacheLimit"));

    // mediaConcurrency takes the ffmpeg-gate capacity branch.
    let (status, body) = send(
        &t.app,
        "PUT",
        "/api/admin/settings",
        Some(&t.token),
        Some(json!({ "mediaConcurrency": "3" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["updated"]
        .as_array()
        .unwrap()
        .iter()
        .any(|k| k == "mediaConcurrency"));

    // A view we didn't touch still renders (network view groups + values).
    let (status, view) = get(
        &t.app,
        "/api/admin/settings?view=transcoder",
        Some(&t.token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(view["view"], json!("transcoder"));
}

#[tokio::test]
async fn store_catalog_requires_settings_manage() {
    let t = test_app();
    let m = member(&t, "store-member");
    let (status, _) = get(&t.app, "/api/admin/store/catalog", Some(&m)).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn store_catalog_reports_an_unreachable_registry_cleanly() {
    let t = test_app();
    // Point the store at a local port that refuses instantly: the fetch fails,
    // the handler returns 200 with the failure in `error` + an empty module list
    // (never the network). Exercises registry_url + fetch(error) + unreachable().
    t.state.settings.set_patch(
        &t.state.db,
        [(
            "moduleRegistryUrl".to_string(),
            json!("http://127.0.0.1:9/none.json"),
        )]
        .into_iter()
        .collect(),
    );
    let (status, body) = get(&t.app, "/api/admin/store/catalog", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["registryUrl"], json!("http://127.0.0.1:9/none.json"));
    assert_eq!(body["modules"].as_array().map(Vec::len), Some(0));
    assert!(body["error"].is_string());
}

// An RFC 110 registry serving the modules it is given: the descriptor, and the
// index beside it. Returns the descriptor URL, which is what an operator pastes.
async fn spawn_registry(modules: serde_json::Value) -> String {
    let ids: Vec<&str> = modules
        .as_array()
        .map(|m| m.iter().filter_map(|e| e["id"].as_str()).collect())
        .unwrap();
    let descriptor =
        json!({ "apiVersion": 1, "name": "Test", "url": "https://test", "modules": ids });
    let serve = |body: serde_json::Value| {
        axum::routing::get(move || {
            let body = body.clone();
            async move { axum::Json(body) }
        })
    };
    let app = axum::Router::new()
        .route("/registry.json", serve(descriptor))
        .route("/index.json", serve(modules));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    format!("http://{addr}/registry.json")
}

// A registry that answers, but cannot produce a catalog - what the first-party
// worker does when its upstream is down.
async fn spawn_degraded_registry() -> String {
    let app = axum::Router::new().route(
        "/registry.json",
        axum::routing::get(|| async {
            (
                StatusCode::SERVICE_UNAVAILABLE,
                axum::Json(json!({ "error": "upstream unavailable" })),
            )
        }),
    );
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    format!("http://{addr}/registry.json")
}

#[tokio::test]
async fn store_catalog_enriches_a_reachable_registry() {
    let t = test_app();
    let url = spawn_registry(json!([
            // A library bundle, which names no target -> compatible.
            { "schemaVersion": 3, "id": "tv.kroma.lib", "name": "Lib", "version": "1.0.0", "library": true,
              "dependencies": { "tv.kroma.dep": "^0.1.0" },
              "artifacts": [{ "target": null, "url": "https://x/lib.kmod", "size": 10, "sha256": "aa" }] },
            // An engine range no server satisfies -> incompatible with a reason.
            { "schemaVersion": 3, "id": "tv.kroma.future", "name": "Future", "version": "2.0.0",
              "engines": { "server": ">=999.0.0" },
              "artifacts": [{ "target": null, "url": "https://x/future.kmod" }] },
            // Only a native build -> refused as one.
            { "schemaVersion": 3, "id": "tv.kroma.alien", "name": "Alien", "version": "1.0.0",
              "artifacts": [{ "target": "x86_64-unknown-linux-musl", "url": "https://x/alien.kmod" }] }
        ]))
    .await;
    t.state.settings.set_patch(
        &t.state.db,
        [("moduleRegistryUrl".to_string(), json!(url.clone()))]
            .into_iter()
            .collect(),
    );

    let (status, body) = get(&t.app, "/api/admin/store/catalog", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["schema"], json!(2));
    assert_eq!(body["registryUrl"], json!(url));
    assert!(body["serverVersion"].is_string());
    assert!(body.get("target").is_none());

    let mods = body["modules"].as_array().expect("modules");
    assert_eq!(mods.len(), 3);
    let by_id = |id: &str| mods.iter().find(|m| m["id"] == json!(id)).unwrap();

    let lib = by_id("tv.kroma.lib");
    assert_eq!(lib["compatible"], json!(true));
    assert_eq!(lib["library"], json!(true));
    assert!(
        lib["url"].is_string(),
        "an artifact naming no target resolves an install URL"
    );
    assert!(lib["installedVersion"].is_null());
    assert_eq!(lib["updateAvailable"], json!(false));
    // The `{ id: range }` map, the one shape a dependency has anywhere.
    assert_eq!(lib["dependencies"], json!({ "tv.kroma.dep": "^0.1.0" }));

    let future = by_id("tv.kroma.future");
    assert_eq!(future["compatible"], json!(false));
    assert!(future["reason"]
        .as_str()
        .unwrap_or_default()
        .contains("requires server >=999.0.0"));
    assert_eq!(future["refusal"]["kind"], json!("engine"));
    assert_eq!(future["refusal"]["range"], json!(">=999.0.0"));
    assert_eq!(future["refusal"]["serverVersion"], body["serverVersion"]);

    let alien = by_id("tv.kroma.alien");
    assert_eq!(alien["compatible"], json!(false));
    assert!(alien["url"].is_null(), "a native build -> no install URL");
    assert_eq!(alien["refusal"]["kind"], json!("native"));
}

// An RFC 110 registry: a descriptor that fronts the one-request index beside it.
async fn spawn_rfc_registry(descriptor: serde_json::Value, index: serde_json::Value) -> String {
    let serve = |body: serde_json::Value| {
        axum::routing::get(move || {
            let body = body.clone();
            async move { axum::Json(body) }
        })
    };
    let app = axum::Router::new()
        .route("/registry.json", serve(descriptor))
        .route("/index.json", serve(index));
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let addr = listener.local_addr().unwrap();
    tokio::spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    format!("http://{addr}/registry.json")
}

#[tokio::test]
async fn the_store_reads_an_rfc_110_registry_through_its_descriptor() {
    let t = test_app();
    // sha256-<base64> of 32 0xab bytes, the form RFC 110 mandates.
    let integrity = "sha256-q6urq6urq6urq6urq6urq6urq6urq6urq6urq6urq6s=";
    let url = spawn_rfc_registry(
        json!({
            "apiVersion": 1,
            "name": "Third party",
            // Deliberately NOT where it is served from: a registry does not get
            // to point the client somewhere else by describing itself as living
            // there, so the index must still be read off the loopback origin.
            "url": "https://elsewhere.example",
            "modules": ["com.acme.app"]
        }),
        json!([
            { "schemaVersion": 3, "id": "com.acme.app", "name": "App", "version": "1.2.0", "library": true,
              "dependencies": { "com.acme.lib": "^1.0.0" },
              "optionalDependencies": { "com.acme.vpn": "*" },
              "artifacts": [{ "target": null, "url": "https://x/app.kmod", "size": 10,
                              "integrity": integrity }] }
        ]),
    )
    .await;
    point_store_at(&t, &url);

    let (status, body) = get(&t.app, "/api/admin/store/catalog", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    let mods = body["modules"].as_array().expect("modules");
    assert_eq!(
        mods.len(),
        1,
        "the descriptor was followed to the index beside it"
    );
    assert_eq!(mods[0]["id"], json!("com.acme.app"));
    assert_eq!(mods[0]["version"], json!("1.2.0"));
    assert_eq!(mods[0]["compatible"], json!(true));
    assert_eq!(mods[0]["dependencies"], json!({ "com.acme.lib": "^1.0.0" }));
    assert_eq!(
        mods[0]["optionalDependencies"],
        json!({ "com.acme.vpn": "*" })
    );
    // `integrity` is what the installer will compare the downloaded bytes to.
    assert_eq!(mods[0]["sha256"], json!("ab".repeat(32)));
}

#[tokio::test]
async fn a_registry_speaking_a_contract_this_server_does_not_know_is_not_read() {
    let t = test_app();
    let url = spawn_rfc_registry(
        json!({ "apiVersion": 99, "name": "Future", "url": "https://f", "modules": ["com.acme.app"] }),
        json!([{ "schemaVersion": 3, "id": "com.acme.app", "name": "App", "version": "1.2.0", "artifacts": [] }]),
    )
    .await;
    point_store_at(&t, &url);

    let (status, body) = get(&t.app, "/api/admin/store/catalog", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["modules"].as_array().map(Vec::len), Some(0));
    assert!(
        body["error"]
            .as_str()
            .unwrap_or_default()
            .contains("apiVersion 99"),
        "{body}"
    );
}

fn point_store_at(t: &crate::api::test_support::TestApp, url: &str) {
    t.state.settings.set_patch(
        &t.state.db,
        [("moduleRegistryUrl".to_string(), json!(url))]
            .into_iter()
            .collect(),
    );
}

#[tokio::test]
async fn the_install_plan_pulls_dependencies_first_and_offers_the_rest() {
    let t = test_app();
    let url = spawn_registry(json!([
        { "schemaVersion": 3, "id": "tv.x.app", "name": "App", "version": "1.0.0",
          "dependencies": { "tv.x.lib": "^1.0.0" },
          "optionalDependencies": { "tv.x.vpn": "*" },
          "consumes": [{ "point": "tv.x.app/download-client" }],
          "artifacts": [{ "target": null, "url": "https://x/app.kmod", "size": 30 }] },
        { "schemaVersion": 3, "id": "tv.x.lib", "name": "Lib", "version": "1.4.0", "library": true,
          "artifacts": [{ "target": null, "url": "https://x/lib.kmod", "size": 12 }] },
        { "schemaVersion": 3, "id": "tv.x.vpn", "name": "VPN", "version": "1.0.0",
          "artifacts": [{ "target": null, "url": "https://x/vpn.kmod", "size": 7 }] },
        { "schemaVersion": 3, "id": "tv.x.engine", "name": "Engine", "version": "1.0.0",
          "contributes": [{ "point": "tv.x.app/download-client", "id": "rqbit" }],
          "artifacts": [{ "target": null, "url": "https://x/engine.kmod", "size": 5 }] }
    ]))
    .await;
    point_store_at(&t, &url);

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "schemaVersion": 3, "id": "tv.x.app" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["requested"], json!("tv.x.app"));

    let modules = body["modules"].as_array().unwrap();
    let ids: Vec<&str> = modules.iter().map(|m| m["id"].as_str().unwrap()).collect();
    assert_eq!(
        ids,
        ["tv.x.lib", "tv.x.app"],
        "a dependency installs before its dependent"
    );
    assert_eq!(modules[0]["requested"], json!(false));
    assert_eq!(modules[1]["requested"], json!(true));
    assert!(modules[1]["installedVersion"].is_null());
    assert_eq!(body["totalSize"], json!(42));

    let optional = body["optional"].as_array().unwrap();
    let by_id = |id: &str| optional.iter().find(|o| o["id"] == json!(id)).unwrap();
    assert_eq!(optional.len(), 2);
    assert!(by_id("tv.x.vpn")["point"].is_null());
    assert_eq!(by_id("tv.x.vpn")["suggested"], json!(false));
    assert_eq!(
        by_id("tv.x.engine")["point"],
        json!("tv.x.app/download-client")
    );
    assert_eq!(by_id("tv.x.engine")["suggested"], json!(true));
    assert_eq!(body["missing"].as_array().unwrap().len(), 0);

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "schemaVersion": 3, "id": "tv.x.app", "include": ["tv.x.app", "tv.x.vpn"] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let ids: Vec<&str> = body["modules"]
        .as_array()
        .unwrap()
        .iter()
        .map(|m| m["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, ["tv.x.lib", "tv.x.app", "tv.x.vpn"]);
    assert_eq!(body["totalSize"], json!(49));
}

#[tokio::test]
async fn planning_a_module_the_registry_does_not_offer_is_a_client_error() {
    let t = test_app();
    let url = spawn_registry(json!([])).await;
    point_store_at(&t, &url);

    let (status, message) = text(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "schemaVersion": 3, "id": "tv.x.ghost" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(message, "'tv.x.ghost' is not in the registry");
}

#[tokio::test]
async fn an_official_registry_that_is_down_stops_a_plan_rather_than_offering_less() {
    let t = test_app();
    point_store_at(&t, "http://127.0.0.1:9/none.json");

    let (status, message) = text(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "schemaVersion": 3, "id": "tv.kroma.torrents" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(message.contains("is unreachable"), "{message}");
}

#[tokio::test]
async fn an_added_registry_that_is_down_leaves_the_official_catalog_usable() {
    let t = test_app();
    let url = spawn_registry(json!([
        { "schemaVersion": 3, "id": "tv.x.app", "name": "App", "version": "1.0.0",
          "artifacts": [{ "target": null, "url": "https://x/app.kmod", "size": 3 }] }
    ]))
    .await;
    point_store_at(&t, &url);
    t.state.settings.set_patch(
        &t.state.db,
        [(
            "moduleRegistries".to_string(),
            json!([
                { "name": "Dead", "url": "https://127.0.0.1:9/modules.json", "enabled": true },
                { "name": "Off", "url": "https://off.example/modules.json", "enabled": false },
            ]),
        )]
        .into_iter()
        .collect(),
    );

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "schemaVersion": 3, "id": "tv.x.app" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["modules"].as_array().unwrap().len(), 1);

    let (status, catalog) = get(&t.app, "/api/admin/store/catalog", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    let rows = catalog["registries"].as_array().unwrap();
    assert_eq!(rows.len(), 4);
    assert_eq!(rows[0]["official"], json!(true));
    assert_eq!(rows[1]["community"], json!(true));
    assert!(
        rows[2]["error"].is_string(),
        "the unreachable one reports its failure: {}",
        rows[2]
    );
    assert_eq!(rows[3]["skipped"], json!("disabled"));
}

#[tokio::test]
async fn the_community_registry_is_listed_second_and_off_until_an_operator_turns_it_on() {
    let t = test_app();
    let url = spawn_registry(json!([])).await;
    point_store_at(&t, &url);

    let (status, catalog) = get(&t.app, "/api/admin/store/catalog", Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    let community = &catalog["registries"][1];
    assert_eq!(community["name"], json!("Community"));
    assert_eq!(
        community["url"],
        json!("https://modules.kroma.tv/community/registry.json")
    );
    assert_eq!(community["community"], json!(true));
    assert_eq!(community["official"], json!(false));
    assert_eq!(community["enabled"], json!(false));
    assert_eq!(community["skipped"], json!("disabled"));
    assert_eq!(catalog["registries"][0]["community"], json!(false));
}

#[tokio::test]
async fn an_operator_turns_the_community_registry_on_through_the_settings() {
    let t = test_app();

    let (status, body) = send(
        &t.app,
        "PUT",
        "/api/admin/settings",
        Some(&t.token),
        Some(json!({ "moduleCommunityRegistry": true })),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["updated"], json!(["moduleCommunityRegistry"]));
    assert_eq!(t.state.settings.get("moduleCommunityRegistry"), json!(true));
}

#[tokio::test]
async fn the_install_plan_is_closed_to_anyone_who_cannot_manage_the_server() {
    let t = test_app();
    let m = member(&t, "plan-member");
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&m),
        Some(json!({ "schemaVersion": 3, "id": "tv.x.app" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn terminating_a_live_session_drops_it_and_tells_the_player_to_stop() {
    let t = test_app();
    let item = crate::api::test_support::demo_item_id("The Matrix");
    send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-kill", "itemId": item, "positionMs": 5000 })),
    )
    .await;

    let mut rx = t.state.events.subscribe();
    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/sessions/sess-kill/stop",
        Some(&t.token),
        Some(json!({ "message": "  Serveur en maintenance  " })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["ok"], json!(true));

    let mut frames = Vec::new();
    while let Ok(envelope) = rx.try_recv() {
        if let Some(json) = envelope.payload_for(&t.user_id) {
            frames.push(serde_json::from_str::<serde_json::Value>(json).expect("event is json"));
        }
    }
    let types: Vec<&str> = frames.iter().map(|f| f["type"].as_str().unwrap()).collect();
    assert_eq!(types, ["playback.terminate", "playback.stopped"]);
    assert_eq!(frames[0]["sessionId"], json!("sess-kill"));
    assert_eq!(frames[0]["message"], json!("Serveur en maintenance"));
    assert_eq!(frames[1]["count"], json!(0));

    let (_, sessions) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
    assert_eq!(sessions["sessions"].as_array().map(Vec::len), Some(0));

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-kill", "itemId": item, "positionMs": 6000 })),
    )
    .await;
    assert_eq!(status, StatusCode::GONE);
}

#[tokio::test]
async fn the_admin_surface_of_a_module_that_is_not_running_is_simply_absent() {
    let t = test_app();
    for path in [
        "/api/admin/m/tv.kroma.ghost",
        "/api/admin/m/tv.kroma.ghost/settings",
    ] {
        let (status, _) = get(&t.app, path, Some(&t.token)).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
    }
}

#[tokio::test]
async fn a_finished_session_lands_in_the_watch_history_chart() {
    let t = test_app();
    let movie = crate::api::test_support::demo_item_id("The Matrix");
    send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-history", "itemId": movie, "positionMs": 0 })),
    )
    .await;
    send(
        &t.app,
        "POST",
        "/api/playback/stop",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-history" })),
    )
    .await;

    let (status, body) = get(&t.app, "/api/admin/stats/history?days=28", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    let buckets = body["buckets"].as_array().expect("buckets");
    assert_eq!(
        body["bucketDays"],
        json!(1),
        "a month is short enough for days"
    );
    assert_eq!(buckets.len(), 28, "{body}");
    assert!(buckets.iter().all(|b| b["tvMs"] == json!(0)), "{body}");
    assert_eq!(body["totalTvMs"], json!(0));
    assert_eq!(body["totals"]["tv"], json!(0));
    assert_eq!(body["totalFilmsMs"], buckets[27]["filmsMs"]);
    assert_eq!(body["totals"]["movie"], buckets[27]["filmsMs"]);

    let episode = crate::api::test_support::demo_item_id("Islands");
    send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-tv", "itemId": episode, "positionMs": 0 })),
    )
    .await;
    send(
        &t.app,
        "POST",
        "/api/playback/stop",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-tv" })),
    )
    .await;
    let (_, body) = get(&t.app, "/api/admin/stats/history?days=28", Some(&t.token)).await;
    let buckets = body["buckets"].as_array().expect("buckets");
    assert_eq!(body["totalTvMs"], buckets[27]["tvMs"]);

    let (status, top) = get(&t.app, "/api/admin/stats/top-users?days=7", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        top["users"]
            .as_array()
            .unwrap()
            .iter()
            .any(|u| u["username"] == json!("owner")),
        "the viewer is in the leaderboard: {top}"
    );
}

#[tokio::test]
async fn an_official_catalog_that_reports_its_own_outage_is_a_failure_not_an_empty_shelf() {
    let t = test_app();
    let url = spawn_degraded_registry().await;
    point_store_at(&t, &url);

    let (status, catalog) = get(&t.app, "/api/admin/store/catalog", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    // A registry that cannot answer is a FAILURE, never a shelf with nothing on
    // it: reported as "0 modules" it would let a lower-priority registry claim
    // first-party ids, and auto-update would install its copies unattended.
    assert!(catalog["error"].is_string(), "{catalog}");
    assert_eq!(catalog["modules"].as_array().map(Vec::len), Some(0));

    let (status, message) = text(
        &t.app,
        "POST",
        "/api/admin/store/plan",
        Some(&t.token),
        Some(json!({ "schemaVersion": 3, "id": "tv.kroma.torrents" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(message.contains("is unreachable"), "{message}");
}

#[tokio::test]
async fn transcodes_names_the_silicon_even_when_nothing_is_re_encoding() {
    let t = test_app();
    let (status, body) = get(&t.app, "/api/admin/transcodes", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["sessions"].as_array().map(Vec::len), Some(0));
    assert_eq!(body["encoding"], json!(0));
    assert_eq!(body["cacheBytes"], json!(0));

    let hardware = &body["hardware"];
    assert!(hardware["accel"].as_str().is_some_and(|a| !a.is_empty()));
    assert!(hardware["reason"].as_str().is_some_and(|r| !r.is_empty()));
    assert!(hardware["accelerated"].is_boolean());
}

#[tokio::test]
async fn transcodes_is_admin_only() {
    let t = test_app();
    let m = member(&t, "transcodes-member");
    let (status, _) = get(&t.app, "/api/admin/transcodes", Some(&m)).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

fn moderator(
    t: &crate::api::test_support::TestApp,
    tag: &str,
    right: Permission,
) -> (String, String) {
    seed_session(
        &t.state,
        &format!("{tag}@test.dev"),
        tag,
        &[Permission::Playback, right],
    )
}

async fn panels_for(
    t: &crate::api::test_support::TestApp,
    token: &str,
    user: &str,
) -> Vec<StatusCode> {
    let mut answers = Vec::new();
    for panel in ["most-watched", "history"] {
        let uri = format!("/api/admin/stats/{panel}?days=0&user={user}");
        answers.push(get(&t.app, &uri, Some(token)).await.0);
    }
    answers
}

#[tokio::test]
async fn a_moderator_cannot_narrow_the_dashboard_panels_to_another_account() {
    let t = test_app();
    let (own_id, own) = moderator(&t, "panel-mod", Permission::RequestsManage);

    let of_another = panels_for(&t, &own, &t.user_id).await;
    let of_nobody = panels_for(&t, &own, "").await;
    let of_itself = panels_for(&t, &own, &own_id).await;
    let by_the_owner = panels_for(&t, &t.token, &own_id).await;

    assert_eq!(of_another, [StatusCode::FORBIDDEN; 2]);
    assert_eq!(of_nobody, [StatusCode::OK; 2]);
    assert_eq!(of_itself, [StatusCode::OK; 2]);
    assert_eq!(by_the_owner, [StatusCode::OK; 2]);
}

#[tokio::test]
async fn a_moderator_without_users_manage_cannot_end_a_session() {
    let t = test_app();
    let item = crate::api::test_support::demo_item_id("The Matrix");
    let ping = json!({ "sessionId": "sess-mod", "itemId": item, "positionMs": 5000 });
    send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(ping),
    )
    .await;
    let (_, reports) = moderator(&t, "stop-reports", Permission::ReportsManage);
    let (_, requests) = moderator(&t, "stop-requests", Permission::RequestsManage);
    let stop = "/api/admin/sessions/sess-mod/stop";

    let by_reports = send(&t.app, "POST", stop, Some(&reports), Some(json!({}))).await;
    let by_requests = send(&t.app, "POST", stop, Some(&requests), Some(json!({}))).await;

    let (_, sessions) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
    assert_eq!(by_reports.0, StatusCode::FORBIDDEN);
    assert_eq!(by_requests.0, StatusCode::FORBIDDEN);
    assert_eq!(sessions["sessions"].as_array().map(Vec::len), Some(1));
}
