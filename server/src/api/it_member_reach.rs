use std::path::Path;

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{household_where_the_viewer_only_sees_films, raw, test_app};

#[tokio::test]
async fn a_member_cannot_read_the_server_log() {
    let t = test_app();
    let (_, member) = t.member("member");

    let (status, _, _) = raw(&t.app, "GET", "/api/logs", Some(&member), None, &[]).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_member_cannot_start_a_library_scan() {
    let t = test_app();
    let (_, member) = t.member("member");

    let (status, _) = t.signed_in(&member).post("/api/scan", None).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_report_on_a_hidden_title_answers_like_an_unknown_one() {
    let h = household_where_the_viewer_only_sees_films();

    let (status, body) = h
        .app
        .signed_in(&h.viewer)
        .post(
            "/api/reports",
            json!({
                "subjectKind": "episode",
                "subjectId": h.episode,
                "category": "other",
            }),
        )
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND, "{body}");
}

#[tokio::test]
async fn no_route_of_the_console_answers_a_member() {
    let t = test_app();
    let (_, member) = t.member("member");
    let routes = routes_under(&Path::new(env!("CARGO_MANIFEST_DIR")).join("src/api/admin"));

    for route in &routes {
        for method in ["GET", "POST", "PUT", "PATCH", "DELETE"] {
            let path = format!("/api/admin{route}");
            let (status, _, _) =
                raw(&t.app, method, &path, Some(&member), Some(json!({})), &[]).await;

            let refused = matches!(
                status,
                StatusCode::FORBIDDEN | StatusCode::METHOD_NOT_ALLOWED
            );
            assert!(refused, "{method} {path}: {status}");
        }
    }
    assert!(routes.len() > 100, "{routes:?}");
}

fn routes_under(folder: &Path) -> Vec<String> {
    let entries = std::fs::read_dir(folder).unwrap();
    entries
        .map(|entry| entry.unwrap().path())
        .flat_map(|path| {
            if path.is_dir() {
                routes_under(&path)
            } else {
                routes_in(&std::fs::read_to_string(path).unwrap())
            }
        })
        .collect()
}

fn routes_in(source: &str) -> Vec<String> {
    source
        .split(".route(")
        .skip(1)
        .filter_map(|call| call.split('"').nth(1))
        .filter(|route| route.starts_with('/'))
        .map(|route| route.replace(['{', '}', '*'], ""))
        .collect()
}
