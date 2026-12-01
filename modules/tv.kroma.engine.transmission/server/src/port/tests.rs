mod conformance;

use kroma::axum::http::StatusCode;
use kroma::testing::{TestApp, TestResponse};
use serde_json::{Value, json};

use crate::TransmissionModule;

async fn ask(method: &str, body: Value) -> TestResponse {
    let app = TestApp::new(TransmissionModule);
    app.post(&format!("/_port/tv.kroma.torrents/client/{method}"), body)
        .await
}

fn unreachable_client() -> Value {
    json!({ "url": "http://127.0.0.1:1", "username": "u", "password": "p" })
}

#[kroma::test]
async fn every_method_is_mounted_where_the_consumer_calls_it() {
    for method in ["test", "add", "pause", "resume", "reannounce", "remove"] {
        let body = json!({ "client": unreachable_client(), "args": { "client_ref": "abc" } });

        let answer = ask(method, body).await;

        assert_eq!(answer.status(), StatusCode::OK, "{method}");
        let answer = answer.json::<Value>();
        assert!(
            answer["Err"].is_string(),
            "{method} lost its reason: {answer}"
        );
    }
}

#[kroma::test]
async fn a_daemon_that_cannot_be_reached_is_a_failed_poll_not_a_forgotten_torrent() {
    let body = json!({ "client": unreachable_client(), "args": { "client_ref": "abc" } });

    let answer = ask("status", body).await;

    assert_eq!(answer.status(), StatusCode::BAD_GATEWAY);
}

#[kroma::test]
async fn statuses_is_not_served() {
    let body = json!({ "client": unreachable_client(), "args": { "client_refs": ["abc"] } });

    let answer = ask("statuses", body).await;

    assert_eq!(answer.status(), StatusCode::NOT_FOUND);
}

#[kroma::test]
async fn caps_name_the_torrent_protocol_alone() {
    let answer = ask("caps", json!({})).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert_eq!(
        answer.json::<Value>(),
        json!({ "Ok": { "protocols": ["torrent"], "torrent_file": false, "batch_status": false } })
    );
}

#[kroma::test]
async fn a_body_with_no_client_at_all_is_refused_inside_the_envelope() {
    let answer = ask("test", json!({})).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert!(
        answer.json::<Value>()["Err"].is_string(),
        "{}",
        answer.text()
    );
}
