use std::sync::{Arc, Mutex};

use super::*;
use crate::{FormPart, Fetch};

fn recorded(origin: &str, body: &'static str) -> Arc<Mutex<Vec<Received>>> {
    let seen = Arc::new(Mutex::new(Vec::new()));
    let log = Arc::clone(&seen);
    serve(
        origin,
        Arc::new(move |received: &Received| {
            log.lock().unwrap().push(received.clone());
            Response {
                status: 200,
                headers: vec![("x-answered-by".into(), "stand-in".into())],
                body: body.as_bytes().to_vec(),
            }
        }),
    );
    seen
}

#[test]
fn a_get_to_a_served_origin_is_answered_with_its_query_and_headers_received() {
    let seen = recorded("http://get.test", r#"{"ok":true}"#);

    let response = Fetch::new()
        .header("x-api-key", "k")
        .query("t", "caps")
        .get("http://get.test/api")
        .unwrap();

    assert_eq!(response.text(), r#"{"ok":true}"#);
    assert_eq!(response.header("x-answered-by"), Some("stand-in"));
    let received = &seen.lock().unwrap()[0];
    assert_eq!((received.method, received.url.as_str()), ("GET", "http://get.test/api?t=caps"));
    assert_eq!(received.headers, [("x-api-key".to_string(), "k".to_string())]);
}

#[test]
fn a_post_carries_its_body_and_its_content_type() {
    let seen = recorded("http://post.test", "");

    Fetch::new()
        .post_json("http://post.test/rpc", &serde_json::json!({ "method": "add" }))
        .unwrap();
    Fetch::new()
        .post_form("http://post.test/login", &[("user", "ana"), ("pass", "a b")])
        .unwrap();

    let seen = seen.lock().unwrap();
    assert_eq!(seen[0].body, br#"{"method":"add"}"#);
    assert_eq!(seen[0].headers, [("content-type".to_string(), "application/json".to_string())]);
    assert_eq!(seen[1].body, b"user=ana&pass=a+b");
}

#[test]
fn a_download_from_a_served_origin_writes_the_body_to_the_file() {
    recorded("http://download.test", "nzb bytes");
    let dir = kroma_testing::temp_dir("fake-download");
    let dest = dir.path().join("a.nzb");

    let response = Fetch::new().download("http://download.test/a.nzb", &dest).unwrap();

    assert!(response.body.is_empty());
    assert_eq!(std::fs::read_to_string(&dest).unwrap(), "nzb bytes");
}

#[test]
fn an_origin_answers_only_its_own_host_and_only_until_it_stops() {
    recorded("http://stop.test", "");

    let longer_host = serving("http://stop.testing/api").is_some();
    let while_served = serving("http://stop.test?x=1").is_some();
    stop("http://stop.test");
    let after = serving("http://stop.test/api").is_some();

    assert_eq!((longer_host, while_served, after), (false, true, false));
}

#[test]
fn a_received_call_reads_its_path_query_header_and_json() {
    let received = Received {
        method: "POST",
        url: "http://read.test/api/v2?mode=add%20url&apikey=k".into(),
        headers: vec![("Content-Type".into(), "application/json".into())],
        body: br#"{"id":7}"#.to_vec(),
    };

    let id: serde_json::Value = received.json();

    assert_eq!(received.path(), "/api/v2");
    assert_eq!(received.query("mode").as_deref(), Some("add url"));
    assert_eq!(received.query("missing"), None);
    assert_eq!(received.header("content-type"), Some("application/json"));
    assert_eq!(id["id"], 7);
}

#[test]
fn an_answer_is_written_as_json_text_or_a_status_and_a_body() {
    let json = Response::from(serde_json::json!({ "ok": true }));
    let failed = Response::from((409, "conflict")).with_header("x-session", "s");

    assert_eq!((json.status, json.text()), (200, r#"{"ok":true}"#.to_string()));
    assert_eq!(json.header("content-type"), Some("application/json"));
    assert_eq!((failed.status, failed.header("x-session")), (409, Some("s")));
    assert_eq!(Response::from("<caps/>").text(), "<caps/>");
}

#[test]
fn a_call_through_a_proxy_is_not_answered_in_process() {
    let seen = recorded("http://proxied.test", "");

    let failed = Fetch::new()
        .socks5("127.0.0.1:1")
        .max_time(2)
        .get("http://proxied.test/api");

    assert!(failed.is_err());
    assert!(seen.lock().unwrap().is_empty());
}

#[test]
fn a_multipart_post_carries_each_part_with_its_boundary() {
    let seen = recorded("http://multipart.test", "");
    let dir = kroma_testing::temp_dir("fake-multipart");
    let file = dir.path().join("channel.zip");
    std::fs::write(&file, "zip").unwrap();

    Fetch::new()
        .post_multipart(
            "http://multipart.test/plugin_install",
            &[("mysubmit", FormPart::Text("Install")), ("archive", FormPart::File(&file))],
        )
        .unwrap();
    let missing = Fetch::new().post_multipart(
        "http://multipart.test/plugin_install",
        &[("archive", FormPart::File(&dir.path().join("gone.zip")))],
    );

    let received = &seen.lock().unwrap()[0];
    let body = received.text();
    assert!(received.header("content-type").unwrap().starts_with("multipart/form-data; boundary="));
    assert!(body.contains("name=\"mysubmit\"\r\n\r\nInstall\r\n"), "{body}");
    assert!(body.contains("filename=\"channel.zip\"\r\nContent-Type: application/octet-stream\r\n\r\nzip\r\n"), "{body}");
    assert!(missing.unwrap_err().to_string().contains("gone.zip"));
}
