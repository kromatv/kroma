use std::sync::Arc;

use axum::http::{header, StatusCode};
use kroma_http::fake;
use serde_json::{json, Value};

use crate::api::test_support::{point_store_at, raw, registry_serving, test_app, TestApp};

const HOST: &str = "https://screenshots.example";
const WEBP: &[u8] = b"RIFF\x04\0\0\0WEBPVP8 ";

async fn listed(t: &TestApp, picture: &str) -> Value {
    let row = json!([{
        "schemaVersion": 3, "id": "tv.kroma.lib", "version": "1.0.0",
        "screenshots": [format!("{HOST}{picture}")],
        "translations": { "fr": { "screenshots": [format!("{HOST}{picture}?fr")] } }
    }]);
    point_store_at(t, &registry_serving(row, &[]).await);
    let (_, catalog) = t.owner().get("/api/admin/store/catalog").await;
    catalog["modules"][0]["screenshots"].clone()
}

#[tokio::test]
async fn a_screenshot_is_fetched_by_this_server_and_sent_under_a_policy_that_runs_nothing() {
    let t = test_app();
    let shown = listed(&t, "/lights.webp").await;
    fake::serve(HOST, Arc::new(|_| kroma_http::Response::new(200, WEBP)));

    let path = shown["fr"][0].as_str().unwrap();
    let (status, headers, _) = raw(&t.app, "GET", path, None, None, &[]).await;

    fake::stop(HOST);
    assert!(!shown.to_string().contains("screenshots.example"));
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_TYPE], "image/webp");
    assert_eq!(headers[header::CACHE_CONTROL], "private, max-age=86400");
    assert!(headers[header::CONTENT_SECURITY_POLICY]
        .to_str()
        .unwrap()
        .contains("default-src 'none'"));
    assert_eq!(headers[header::CONTENT_LENGTH], WEBP.len().to_string());
}

#[tokio::test]
async fn a_screenshot_its_host_does_not_have_is_not_found() {
    let t = test_app();
    let origin = "https://empty.example";
    fake::serve(origin, Arc::new(|_| kroma_http::Response::new(404, "gone")));
    let row = json!([{
        "schemaVersion": 3, "id": "tv.kroma.lib", "version": "1.0.0",
        "screenshots": [format!("{origin}/one.png")]
    }]);
    point_store_at(&t, &registry_serving(row, &[]).await);
    let (_, catalog) = t.owner().get("/api/admin/store/catalog").await;
    let path = catalog["modules"][0]["screenshots"]["en"][0].clone();

    let (status, _, _) = raw(&t.app, "GET", path.as_str().unwrap(), None, None, &[]).await;

    fake::stop(origin);
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_path_this_server_did_not_sign_is_refused() {
    let t = test_app();

    let forged = "/api/images/module/AAAA/aHR0cHM6Ly8xMC4wLjAuMS8";
    let (status, _, _) = raw(&t.app, "GET", forged, None, None, &[]).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}
