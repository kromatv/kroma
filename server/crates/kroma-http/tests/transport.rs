mod support;

use kroma_http::{Fetch, FormPart};
use support::{one_shot_server, one_shot_server_at, read_request, text};

// The 401 closes its connection, so curl's second try is a second accept.
fn digest_challenge_server() -> (String, std::thread::JoinHandle<Vec<u8>>) {
    use std::io::Write;
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/plugin_install", listener.local_addr().unwrap());
    let handle = std::thread::spawn(move || {
        let (mut unauthed, _) = listener.accept().unwrap();
        read_request(&mut unauthed);
        unauthed
            .write_all(
                b"HTTP/1.1 401 Unauthorized\r\n\
                  WWW-Authenticate: Digest realm=\"rokudev\", qop=\"auth\", nonce=\"nOnCe\"\r\n\
                  connection: close\r\ncontent-length: 0\r\n\r\n",
            )
            .unwrap();
        drop(unauthed);
        let (mut authed, _) = listener.accept().unwrap();
        let request = read_request(&mut authed);
        authed
            .write_all(b"HTTP/1.1 200 OK\r\ncontent-length: 15\r\n\r\nInstall Success")
            .unwrap();
        request
    });
    (url, handle)
}

#[test]
fn post_bytes_round_trips_arbitrary_binary() {
    let body: Vec<u8> = (0u8..=255).collect();
    let (url, server) = one_shot_server("HTTP/1.1 201 Created", "");

    let resp = Fetch::new()
        .post_bytes(&url, "application/octet-stream", &body)
        .unwrap();

    let request = server.join().unwrap();
    assert!(
        request.ends_with(&body),
        "every byte value must survive the transfer"
    );
    assert_eq!(resp.status, 201);
}

#[test]
fn a_get_carries_its_headers_and_url_encodes_its_query() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", r#"{"ok":true}"#);
    let resp = Fetch::new()
        .header("X-Api-Key", "secret")
        .query("q", "the matrix")
        .query("cat", "2000&2010")
        .get(&url)
        .unwrap();

    let request = text(&server.join().unwrap());
    assert!(request.starts_with("GET /?"), "{request}");
    assert!(request.contains("q=the+matrix"), "{request}");
    assert!(
        request.contains("cat=2000%262010"),
        "a reserved char must be escaped: {request}"
    );
    assert!(request.contains("X-Api-Key: secret"), "{request}");
    assert_eq!(resp.status, 200);
    assert_eq!(resp.header("content-type"), Some("application/json"));
    assert_eq!(resp.text(), r#"{"ok":true}"#);
}

#[test]
fn the_curl_every_call_runs_answers() {
    assert!(kroma_http::curl_available());
}

#[test]
fn a_get_without_query_parameters_sends_a_bare_path() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "hi");
    let resp = Fetch::new().get(&url).unwrap();
    let request = text(&server.join().unwrap());
    assert!(request.starts_with("GET / HTTP/"), "{request}");
    assert_eq!(resp.text(), "hi");
}

#[test]
fn get_json_deserializes_a_2xx_body() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", r#"{"version":"4.6.7"}"#);
    #[derive(serde::Deserialize)]
    struct Version {
        version: String,
    }
    let parsed: Version = Fetch::new().get_json(&url).unwrap();
    server.join().unwrap();
    assert_eq!(parsed.version, "4.6.7");
}

#[test]
fn get_json_surfaces_the_status_and_body_of_a_non_2xx() {
    let (url, server) = one_shot_server("HTTP/1.1 403 Forbidden", "wrong api key");
    let err = Fetch::new()
        .get_json::<serde_json::Value>(&url)
        .unwrap_err()
        .to_string();
    server.join().unwrap();
    assert!(err.contains("403"), "{err}");
    assert!(err.contains("wrong api key"), "{err}");
}

#[test]
fn a_form_post_url_encodes_every_field() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "Ok.");
    let resp = Fetch::new()
        .post_form(&url, &[("username", "admin"), ("password", "p&ss word")])
        .unwrap();

    let request = text(&server.join().unwrap());
    assert!(request.starts_with("POST / HTTP/"), "{request}");
    assert!(request
        .to_lowercase()
        .contains("content-type: application/x-www-form-urlencoded"));
    assert!(
        request.ends_with("username=admin&password=p%26ss+word"),
        "{request}"
    );
    assert_eq!(resp.text(), "Ok.");
}

#[test]
fn a_form_post_with_no_fields_sends_a_post_with_an_empty_body() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "");

    let resp = Fetch::new().post_form(&url, &[]).unwrap();

    let request = text(&server.join().unwrap());
    assert!(request.starts_with("POST / HTTP/"), "{request}");
    assert!(
        request.to_lowercase().contains("content-length: 0"),
        "{request}"
    );
    assert_eq!(resp.status, 200);
}

#[test]
fn a_multipart_post_sends_a_literal_part_and_the_file_it_is_given() {
    let dir = kroma_testing::temp_dir("http-multipart");
    let zip = dir.path().join("channel.zip");
    std::fs::write(&zip, b"PK\x03\x04channel").unwrap();
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "Install Success");

    let resp = Fetch::new()
        .post_multipart(
            &url,
            &[
                ("mysubmit", FormPart::Text("Replace")),
                ("archive", FormPart::File(&zip)),
            ],
        )
        .unwrap();

    let request = text(&server.join().unwrap());
    assert!(request.starts_with("POST / HTTP/"), "{request}");
    assert!(
        request
            .to_lowercase()
            .contains("content-type: multipart/form-data"),
        "{request}"
    );
    assert!(request.contains(r#"name="mysubmit""#), "{request}");
    assert!(request.contains("Replace"), "{request}");
    assert!(
        request.contains(r#"name="archive"; filename="channel.zip""#),
        "{request}"
    );
    assert!(request.contains("PK\x03\x04channel"), "{request}");
    assert_eq!(resp.text(), "Install Success");
}

#[test]
fn a_digest_challenge_is_answered_with_the_user_and_never_the_password() {
    let (url, server) = digest_challenge_server();

    let resp = Fetch::new()
        .max_time(5)
        .digest("rokudev", "hunter2")
        .post_form(&url, &[])
        .unwrap();

    let authed = text(&server.join().unwrap());
    assert!(authed.contains("Authorization: Digest "), "{authed}");
    assert!(authed.contains(r#"username="rokudev""#), "{authed}");
    assert!(!authed.contains("hunter2"), "{authed}");
    assert_eq!(resp.status, 200);
    assert_eq!(resp.text(), "Install Success");
}

#[test]
fn a_json_post_sends_the_serialized_body() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "{}");
    Fetch::new()
        .post_json(&url, &serde_json::json!({ "method": "torrent-get" }))
        .unwrap();
    let request = text(&server.join().unwrap());
    assert!(
        request
            .to_lowercase()
            .contains("content-type: application/json"),
        "{request}"
    );
    assert!(
        request.ends_with(r#"{"method":"torrent-get"}"#),
        "{request}"
    );
}

#[test]
fn a_form_field_cannot_inject_a_second_curl_option() {
    let dir = kroma_testing::temp_dir("http-inject");
    let stolen = dir.path().join("stolen.txt");
    let password = format!("p\"\noutput = \"{}", stolen.display());
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "Ok.");

    let resp = Fetch::new()
        .post_form(&url, &[("password", &password)])
        .unwrap();

    let request = text(&server.join().unwrap());
    assert!(
        !stolen.exists(),
        "an injected --output would have written this file"
    );
    assert!(
        request.contains("password=p%22%0Aoutput+%3D+%22"),
        "{request}"
    );
    assert_eq!(resp.text(), "Ok.");
}

#[test]
fn a_header_value_reaches_the_server_with_its_quotes_and_backslashes() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "ok");
    Fetch::new()
        .header("X-Api-Key", r#"se"cr\et"#)
        .get(&url)
        .unwrap();
    let request = text(&server.join().unwrap());
    assert!(request.contains("X-Api-Key: se\"cr\\et"), "{request}");
}

#[test]
fn a_header_value_carrying_crlf_cannot_split_the_request() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "ok");
    Fetch::new()
        .header("X-Api-Key", "k\r\nX-Injected: 1")
        .get(&url)
        .unwrap();
    let request = text(&server.join().unwrap());
    assert!(!request.contains("\r\nX-Injected"), "{request}");
    assert!(request.contains("X-Api-Key: kX-Injected: 1"), "{request}");
}

#[test]
fn post_bytes_sends_the_declared_content_type_and_body() {
    let (url, server) = one_shot_server("HTTP/1.1 201 Created", "");
    let resp = Fetch::new()
        .post_bytes(&url, "application/octet-stream", b"\x00\x01binary")
        .unwrap();
    let request = text(&server.join().unwrap());
    assert!(
        request
            .to_lowercase()
            .contains("content-type: application/octet-stream"),
        "{request}"
    );
    assert!(request.ends_with("\u{0}\u{1}binary"), "{request}");
    assert_eq!(resp.status, 201);
}

#[test]
fn a_refused_connection_reports_the_curl_exit_code() {
    let err = Fetch::new()
        .max_time(5)
        .get("http://127.0.0.1:1/")
        .unwrap_err()
        .to_string();
    assert!(err.contains("curl exit"), "{err}");
}

#[test]
fn a_range_in_a_url_is_one_request() {
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "one");

    let outcome = Fetch::new().max_time(5).get(&format!("{url}p[1-3]"));

    let request = text(&server.join().unwrap());
    assert!(request.starts_with("GET /p[1-3] HTTP/"), "{request}");
    assert_eq!(outcome.unwrap().text(), "one");
}

#[test]
fn a_download_never_substitutes_the_output_path() {
    let dir = kroma_testing::temp_dir("transport-glob");
    std::fs::create_dir(dir.path().join("in")).unwrap();
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "body");

    let outcome = Fetch::new()
        .max_time(5)
        .download(&format!("{url}x?{{../escaped}}"), &dir.path().join("in/#1"));

    server.join().unwrap();
    assert!(!dir.path().join("escaped").exists());
    assert_eq!(outcome.unwrap().status, 200);
    assert_eq!(std::fs::read(dir.path().join("in/#1")).unwrap(), b"body");
}

#[test]
fn a_bracketed_ipv6_host_is_still_reached() {
    let (url, server) = one_shot_server_at("[::1]:0", "HTTP/1.1 200 OK", "six");

    let outcome = Fetch::new().max_time(5).get(&url);

    let request = text(&server.join().unwrap());
    assert!(url.starts_with("http://[::1]:"), "{url}");
    assert!(request.starts_with("GET / HTTP/"), "{request}");
    assert_eq!(outcome.unwrap().text(), "six");
}

#[test]
fn a_header_that_is_not_utf8_still_leaves_the_status_and_the_body() {
    use std::io::Write;
    let listener = std::net::TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("http://{}/", listener.local_addr().unwrap());
    let server = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        read_request(&mut stream);
        stream
            .write_all(
                b"HTTP/1.1 200 OK\r\n\
                  content-disposition: attachment; filename=\"S\xe9rie.torrent\"\r\n\
                  content-length: 2\r\n\r\nd8",
            )
            .unwrap();
    });

    let resp = Fetch::new().get(&url).unwrap();

    server.join().unwrap();
    assert_eq!(resp.status, 200);
    assert_eq!(resp.body, b"d8");
    assert_eq!(
        resp.header("content-disposition"),
        Some("attachment; filename=\"S\u{fffd}rie.torrent\"")
    );
}
