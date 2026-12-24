use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{point_store_at, registry_serving, test_app};

#[tokio::test]
async fn store_catalog_requires_settings_manage() {
    let t = test_app();
    let m = t.member("store-member").1;
    let (status, _) = t.signed_in(&m).get("/api/admin/store/catalog").await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn store_catalog_reports_an_unreachable_registry_cleanly() {
    let t = test_app();
    // Point the store at a local port that refuses instantly: the fetch fails,
    // the handler returns 200 with the failure in `error` + an empty module list
    // (never the network). Exercises registry_url + fetch(error) + unreachable().
    point_store_at(&t, "http://127.0.0.1:9/none.json");
    let (status, body) = t.owner().get("/api/admin/store/catalog").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["registryUrl"], json!("http://127.0.0.1:9/none.json"));
    assert_eq!(body["modules"].as_array().map(Vec::len), Some(0));
    assert!(body["error"].is_string());
}

#[tokio::test]
async fn store_catalog_enriches_a_reachable_registry() {
    let t = test_app();
    let url = registry_serving(json!([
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
        ]), &[])
    .await;
    point_store_at(&t, &url);

    let (status, body) = t.owner().get("/api/admin/store/catalog").await;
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

#[tokio::test]
async fn the_admin_surface_of_a_module_that_is_not_running_is_simply_absent() {
    let t = test_app();
    for path in [
        "/api/admin/m/tv.kroma.ghost",
        "/api/admin/m/tv.kroma.ghost/settings",
    ] {
        let (status, _) = t.owner().get(path).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{path}");
    }
}
