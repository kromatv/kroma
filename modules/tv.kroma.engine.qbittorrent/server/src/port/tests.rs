mod conformance;

use kroma::axum::http::StatusCode;
use kroma::testing::{TestApp, TestResponse};
use serde_json::{Value, json};

use crate::QbittorrentModule;

async fn ask(method: &str, body: Value) -> TestResponse {
    let app = TestApp::new(QbittorrentModule);
    app.post(&format!("/_port/tv.kroma.torrents/client/{method}"), body)
        .await
}

fn unreachable_client() -> Value {
    json!({ "url": "http://127.0.0.1:1", "username": "u", "password": "p" })
}

#[kroma::test]
async fn every_method_is_mounted_where_the_consumer_calls_it() {
    for method in [
        "test",
        "add",
        "statuses",
        "pause",
        "resume",
        "reannounce",
        "remove",
    ] {
        let body = json!({
            "client": unreachable_client(),
            "args": { "client_ref": "abc", "client_refs": ["abc"] },
        });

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
async fn an_add_carrying_a_large_torrent_file_is_not_refused_for_its_size() {
    let body = json!({
        "client": unreachable_client(),
        "args": { "magnet_or_url": "https://t/1", "label": "kroma", "torrent_b64": "A".repeat(4 * 1024 * 1024) },
    });

    let answer = ask("add", body).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert!(
        answer.json::<Value>()["Err"].is_string(),
        "{}",
        answer.text()
    );
}

#[kroma::test]
async fn a_torrent_file_that_is_not_base64_is_refused_with_a_reason() {
    let body = json!({
        "client": unreachable_client(),
        "args": { "magnet_or_url": "https://t/1", "torrent_b64": "not base64 at all!" },
    });

    let answer = ask("add", body).await;

    assert_eq!(
        answer.json::<Value>(),
        json!({ "Err": "the .torrent file did not arrive intact" })
    );
}

#[kroma::test]
async fn caps_name_the_torrent_protocol_the_file_upload_and_the_batch_poll() {
    let answer = ask("caps", json!({})).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert_eq!(
        answer.json::<Value>(),
        json!({ "Ok": { "protocols": ["torrent"], "torrent_file": true, "batch_status": true } })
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
