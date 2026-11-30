mod conformance;

use kroma::axum::http::StatusCode;
use kroma::testing::{TestApp, TestResponse};
use serde_json::{Value, json};

use crate::NzbGetModule;

async fn ask(method: &str, body: Value) -> TestResponse {
    let app = TestApp::new(NzbGetModule);
    app.post(&format!("/_port/tv.kroma.torrents/client/{method}"), body)
        .await
}

fn unreachable_client() -> Value {
    json!({ "url": "http://127.0.0.1:1", "username": "u", "password": "p" })
}

#[kroma::test]
async fn caps_answers_usenet_inside_the_ok_envelope() {
    let body = json!({ "client": unreachable_client(), "args": {} });

    let answer = ask("caps", body).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert_eq!(
        answer.json::<Value>(),
        json!({ "Ok": { "protocols": ["usenet"], "torrent_file": false, "batch_status": false } })
    );
}

#[kroma::test]
async fn reannounce_is_a_no_op_that_succeeds() {
    let body = json!({ "client": unreachable_client(), "args": { "client_ref": "7" } });

    let answer = ask("reannounce", body).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert_eq!(answer.json::<Value>(), json!({ "Ok": null }));
}

#[kroma::test]
async fn every_networked_method_fails_inside_err_when_the_daemon_is_down() {
    for method in ["test", "pause", "resume", "remove"] {
        let body = json!({ "client": unreachable_client(), "args": { "client_ref": "7" } });

        let answer = ask(method, body).await;

        assert_eq!(answer.status(), StatusCode::OK, "{method}");
        let answer = answer.json::<Value>();
        assert!(answer["Err"].is_string(), "{method}: {answer}");
    }
}

#[kroma::test]
async fn an_add_for_a_torrent_is_refused_before_any_request_is_made() {
    for protocol in ["torrent", ""] {
        let body = json!({
            "client": unreachable_client(),
            "args": { "protocol": protocol, "magnet_or_url": "http://x/a.nzb", "name": "n", "label": "kroma" },
        });

        let answer = ask("add", body).await;

        assert_eq!(answer.status(), StatusCode::OK);
        assert_eq!(
            answer.json::<Value>(),
            json!({ "Err": "NZBGet downloads usenet releases only, not torrent" })
        );
    }
}

#[kroma::test]
async fn a_daemon_that_cannot_be_reached_is_a_failed_poll_not_a_forgotten_job() {
    let body = json!({ "client": unreachable_client(), "args": { "client_ref": "7" } });

    let answer = ask("status", body).await;

    assert_eq!(answer.status(), StatusCode::BAD_GATEWAY);
}

#[kroma::test]
async fn a_body_with_no_client_is_refused_inside_the_envelope() {
    let answer = ask("test", json!({})).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert!(
        answer.json::<Value>()["Err"].is_string(),
        "{}",
        answer.text()
    );
}

#[kroma::test]
async fn a_status_for_a_reference_that_is_not_an_nzbget_id_is_none_without_a_call() {
    let body = json!({ "client": unreachable_client(), "args": { "client_ref": "abc" } });

    let answer = ask("status", body).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert_eq!(answer.json::<Value>(), Value::Null);
}
