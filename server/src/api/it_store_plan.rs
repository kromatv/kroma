use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{point_store_at, registry_serving, test_app, text};

#[tokio::test]
async fn the_install_plan_pulls_dependencies_first_and_offers_the_rest() {
    let t = test_app();
    let url = registry_serving(json!([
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
    ]), &[])
    .await;
    point_store_at(&t, &url);

    let (status, body) = t
        .owner()
        .post(
            "/api/admin/store/plan",
            json!({ "schemaVersion": 3, "id": "tv.x.app" }),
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

    let (status, body) = t
        .owner()
        .post(
            "/api/admin/store/plan",
            json!({ "schemaVersion": 3, "id": "tv.x.app", "include": ["tv.x.app", "tv.x.vpn"] }),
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
    let url = registry_serving(json!([]), &[]).await;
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
async fn the_install_plan_is_closed_to_anyone_who_cannot_manage_the_server() {
    let t = test_app();
    let m = t.member("plan-member").1;
    let (status, _) = t
        .signed_in(&m)
        .post(
            "/api/admin/store/plan",
            json!({ "schemaVersion": 3, "id": "tv.x.app" }),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}
