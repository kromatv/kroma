use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{
    point_store_at, registry_serving, store_settings, stub_service, test_app, text,
};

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
    let base = stub_service(app).await;
    format!("{base}/registry.json")
}

// An RFC 110 registry: a descriptor that fronts the one-request index beside it.
async fn spawn_rfc_registry(descriptor: Value, index: Value) -> String {
    let serve = |body: Value| {
        axum::routing::get(move || {
            let body = body.clone();
            async move { axum::Json(body) }
        })
    };
    let app = axum::Router::new()
        .route("/registry.json", serve(descriptor))
        .route("/index.json", serve(index));
    let base = stub_service(app).await;
    format!("{base}/registry.json")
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

    let (status, body) = t.owner().get("/api/admin/store/catalog").await;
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

    let (status, body) = t.owner().get("/api/admin/store/catalog").await;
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

#[tokio::test]
async fn an_added_registry_that_is_down_leaves_the_official_catalog_usable() {
    let t = test_app();
    let url = registry_serving(
        json!([
            { "schemaVersion": 3, "id": "tv.x.app", "name": "App", "version": "1.0.0",
              "artifacts": [{ "target": null, "url": "https://x/app.kmod", "size": 3 }] }
        ]),
        &[],
    )
    .await;
    point_store_at(&t, &url);
    store_settings(
        &t,
        &[(
            "moduleRegistries",
            json!([
                { "name": "Dead", "url": "https://127.0.0.1:9/modules.json", "enabled": true },
                { "name": "Off", "url": "https://off.example/modules.json", "enabled": false },
            ]),
        )],
    );

    let (status, body) = t
        .owner()
        .post(
            "/api/admin/store/plan",
            json!({ "schemaVersion": 3, "id": "tv.x.app" }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["modules"].as_array().unwrap().len(), 1);

    let (status, catalog) = t.owner().get("/api/admin/store/catalog").await;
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
    let url = registry_serving(json!([]), &[]).await;
    point_store_at(&t, &url);

    let (status, catalog) = t.owner().get("/api/admin/store/catalog").await;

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

    let (status, body) = t
        .owner()
        .put(
            "/api/admin/settings",
            json!({ "moduleCommunityRegistry": true }),
        )
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["updated"], json!(["moduleCommunityRegistry"]));
    assert_eq!(t.state.settings.get("moduleCommunityRegistry"), json!(true));
}

#[tokio::test]
async fn an_official_catalog_that_reports_its_own_outage_is_a_failure_not_an_empty_shelf() {
    let t = test_app();
    let url = spawn_degraded_registry().await;
    point_store_at(&t, &url);

    let (status, catalog) = t.owner().get("/api/admin/store/catalog").await;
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
