mod conformance;

use kroma::axum::http::StatusCode;
use kroma::testing::{FakeUpstream, TestApp, TestResponse};
use serde_json::{Value, json};

use crate::SabnzbdModule;

async fn ask(method: &str, body: Value) -> TestResponse {
    let app = TestApp::new(SabnzbdModule);
    app.post(&format!("/_port/tv.kroma.torrents/client/{method}"), body)
        .await
}

fn client(url: &str) -> Value {
    json!({ "url": url, "settings": { "apiKey": "key" } })
}

fn unreachable_client() -> Value {
    client("http://127.0.0.1:1")
}

#[kroma::test]
async fn caps_say_usenet_and_nothing_else() {
    let body = json!({ "client": unreachable_client(), "args": {} });

    let answer = ask("caps", body).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert_eq!(
        answer.json::<Value>(),
        json!({ "Ok": { "protocols": ["usenet"], "torrent_file": false, "batch_status": false } })
    );
}

#[kroma::test]
async fn reannounce_is_a_no_op() {
    let body = json!({ "client": unreachable_client(), "args": { "client_ref": "n" } });

    let answer = ask("reannounce", body).await;

    assert_eq!(answer.json::<Value>(), json!({ "Ok": null }));
}

#[kroma::test]
async fn every_method_is_mounted_where_the_consumer_calls_it() {
    for method in ["test", "add", "pause", "resume", "remove"] {
        let body = json!({
            "client": unreachable_client(),
            "args": { "protocol": "usenet", "client_ref": "n", "magnet_or_url": "http://idx/a.nzb" },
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
async fn a_daemon_that_cannot_be_reached_is_a_failed_poll_not_a_forgotten_job() {
    let body = json!({ "client": unreachable_client(), "args": { "client_ref": "n" } });

    let answer = ask("status", body).await;

    assert_eq!(answer.status(), StatusCode::BAD_GATEWAY);
}

#[kroma::test]
async fn a_body_with_no_client_at_all_is_refused_inside_the_envelope() {
    let answer = ask("test", json!({})).await;

    assert_eq!(answer.status(), StatusCode::OK);
    assert_eq!(
        answer.json::<Value>(),
        json!({ "Err": "the SABnzbd API key is not set" })
    );
}

#[kroma::test]
async fn an_add_with_no_protocol_is_refused_as_a_torrent() {
    let body = json!({
        "client": unreachable_client(),
        "args": { "magnet_or_url": "magnet:?xt=urn:btih:AB", "label": "kroma" },
    });

    let answer = ask("add", body).await;

    assert_eq!(
        answer.json::<Value>(),
        json!({ "Err": "SABnzbd downloads usenet releases only, this one is torrent" })
    );
}

#[kroma::test]
async fn a_completed_job_crosses_with_its_folder_and_every_key_the_consumer_reads() {
    let s = FakeUpstream::new().get("/api", |call| match call.query("mode").as_deref() {
        Some("history") => json!({ "history": { "slots": [
            { "nzo_id": "n", "status": "Completed", "name": "A", "storage": "/c/A", "bytes": 10 }
        ] } }),
        _ => json!({ "queue": { "slots": [] } }),
    });
    let body = json!({ "client": client(&s.url()), "args": { "client_ref": "n" } });

    let answer = ask("status", body).await;

    assert_eq!(
        answer.json::<Value>(),
        json!({
            "client_ref": "n",
            "name": "A",
            "info_hash": null,
            "progress": 1.0,
            "state": "completed",
            "down_bps": 0,
            "up_bps": 0,
            "peers": 0,
            "peers_seen": 0,
            "size_bytes": 10,
            "save_path": "/c/A",
            "files": [],
            "error": null,
            "lifetime_downloaded_bytes": 10,
            "lifetime_uploaded_bytes": 0,
        })
    );
}

#[kroma::test]
async fn an_add_answers_the_nzo_id() {
    let s = FakeUpstream::new().get(
        "/api",
        |_| json!({ "status": true, "nzo_ids": ["SABnzbd_nzo_a"] }),
    );
    let body = json!({
        "client": client(&s.url()),
        "args": { "protocol": "usenet", "magnet_or_url": "http://idx/a.nzb", "name": "A", "label": "kroma" },
    });

    let answer = ask("add", body).await;

    assert_eq!(answer.json::<Value>(), json!({ "Ok": "SABnzbd_nzo_a" }));
}

#[kroma::test]
async fn the_api_key_is_read_out_of_the_client_settings() {
    let s = FakeUpstream::new().get("/api", |_| json!({ "version": "4.3.2" }));
    let body = json!({
        "client": { "kind": "sabnzbd", "url": s.url(), "username": "", "password": "", "settings": { "apiKey": "abc" } },
    });

    ask("test", body).await;

    assert_eq!(s.requests()[0].query("apikey").as_deref(), Some("abc"));
}
