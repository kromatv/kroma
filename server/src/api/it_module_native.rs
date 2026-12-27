use axum::http::StatusCode;

use crate::api::test_support::{installed_module, raw, test_app, text, TestApp};

const NOTES: &str = "tv.kroma.notes";
const FE_REMOTE: &str = r#", "feRemote": { "module": "./remoteEntry.js" }"#;
const NATIVE_SOURCE: &str = "exports.default = 1;";

fn install_frontend(t: &TestApp, files: &[(&str, &str)]) {
    installed_module(t, NOTES, FE_REMOTE);
    let fe = t
        .state
        .config
        .data_dir
        .join(kroma_module_supervisor::INSTALLED_DIR)
        .join(NOTES)
        .join("fe");
    std::fs::create_dir_all(&fe).unwrap();
    for (name, body) in files {
        std::fs::write(fe.join(name), body).unwrap();
    }
}

async fn listed_frontend(t: &TestApp) -> serde_json::Value {
    let (_, body) = t.owner().get("/api/modules").await;
    let notes = body
        .as_array()
        .unwrap()
        .iter()
        .find(|m| m["id"] == NOTES)
        .cloned()
        .unwrap();
    notes["frontend"].clone()
}

#[tokio::test]
async fn the_module_list_says_when_the_bundle_carries_a_native_script() {
    let t = test_app();
    install_frontend(
        &t,
        &[
            ("remoteEntry.js", "export default 1;"),
            ("native.js", NATIVE_SOURCE),
        ],
    );

    let frontend = listed_frontend(&t).await;

    assert_eq!(frontend["native"], true, "{frontend}");
}

#[tokio::test]
async fn a_bundle_without_a_native_script_names_no_native_flag() {
    let t = test_app();
    install_frontend(&t, &[("remoteEntry.js", "export default 1;")]);

    let frontend = listed_frontend(&t).await;

    assert!(frontend["revision"].is_string(), "{frontend}");
    assert!(frontend.get("native").is_none(), "{frontend}");
}

#[tokio::test]
async fn the_native_script_is_served_as_javascript_and_held_under_its_revision() {
    let t = test_app();
    install_frontend(
        &t,
        &[
            ("remoteEntry.js", "export default 1;"),
            ("native.js", NATIVE_SOURCE),
        ],
    );
    let frontend = listed_frontend(&t).await;
    let uri = format!(
        "/modules/{NOTES}@{}/native.js",
        frontend["revision"].as_str().unwrap()
    );

    let (status, headers, _) = raw(&t.app, "GET", &uri, None, None, &[]).await;
    let (_, body) = text(&t.app, "GET", &uri, None, None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers["content-type"], "text/javascript; charset=utf-8");
    assert_eq!(
        headers["cache-control"],
        "public, max-age=31536000, immutable"
    );
    assert_eq!(body, NATIVE_SOURCE);
}

#[tokio::test]
async fn a_modules_own_routes_hear_the_query_through_both_doors() {
    let t = test_app();
    let echo = |uri: axum::http::Uri| async move { uri.to_string() };
    t.supervisor
        .stand_in(NOTES, axum::Router::new().fallback(echo));

    let mut heard = Vec::new();
    for door in ["admin/m", "module"] {
        let uri = format!("/api/{door}/{NOTES}/list?page=2");
        heard.push(text(&t.app, "GET", &uri, Some(&t.token), None).await.1);
    }

    assert!(
        heard.iter().all(|h| h.ends_with("/list?page=2")),
        "{heard:?}"
    );
}
