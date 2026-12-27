mod repositories;

use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{
    point_store_at, registry_serving, store_settings, stub_service, test_app, text,
};

// As the first-party worker answers when its upstream is down.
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
    let integrity = "sha256-q6urq6urq6urq6urq6urq6urq6urq6urq6urq6urq6s=";
    let url = spawn_rfc_registry(
        json!({
            "apiVersion": 1,
            "name": "Third party",
            // Not where it is served from: a registry cannot point the client elsewhere.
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
async fn an_address_that_serves_no_list_of_modules_is_not_read_as_a_registry() {
    let t = test_app();
    point_store_at(&t, &registry_serving(json!({ "not": "a list" }), &[]).await);

    let (_, body) = t.owner().get("/api/admin/store/catalog").await;

    let error = body["error"].as_str().unwrap_or_default();
    assert!(error.starts_with("not an RFC 110 registry"), "{body}");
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
    // Read as "0 modules", it would let a lower registry claim first-party ids, and the
    // auto-update would install its copies.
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
async fn a_registry_is_previewed_at_an_https_address_of_at_most_512_letters() {
    let t = test_app();
    let owner = t.owner();
    let previewed = async |scheme: &str, length: usize| {
        let url = format!("{:a<length$}", format!("{scheme}://127.0.0.1:1/"));
        let uri = "/api/admin/store/registry-preview";
        owner.post(uri, json!({ "url": url })).await
    };

    let (read, answer) = previewed("https", 512).await;
    let (too_long, _) = previewed("https", 513).await;
    let (plain, _) = previewed("http", 60).await;

    assert_eq!(read, StatusCode::OK);
    assert!(answer["error"].is_string(), "{answer}");
    assert_eq!([too_long, plain], [StatusCode::BAD_REQUEST; 2]);
}
