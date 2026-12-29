mod support;

use std::io::{Read, Write};
use std::net::{Shutdown, TcpListener, TcpStream};
use std::sync::{Arc, Mutex, OnceLock};
use std::thread::JoinHandle;

use kroma_http::egress::{self, Decision, Exchange, Gateway, Outgoing, Route, Ruling, BLOCKED};
use kroma_http::{fake, Fetch, PeerKey};
use kroma_testing::TlsDevice;
use support::{one_shot_server, read_request, text};

fn recorded() -> &'static Mutex<Vec<Exchange>> {
    static RECORDED: OnceLock<Mutex<Vec<Exchange>>> = OnceLock::new();
    RECORDED.get_or_init(|| Mutex::new(Vec::new()))
}

fn rule_for(outgoing: &Outgoing) -> Ruling {
    let (decision, rule) = match outgoing.purpose {
        "test-blocked" => (Decision::Block("the test says no".into()), "r-block"),
        "test-proxied" => (Decision::Proxy("socks5://127.0.0.1:9".into()), "r-vpn"),
        _ => (Decision::Direct, "r-direct"),
    };
    Ruling {
        decision,
        rule: Some(rule.to_string()),
    }
}

fn install_hooks() {
    static INSTALLED: OnceLock<()> = OnceLock::new();
    INSTALLED.get_or_init(|| {
        egress::set_gate(Arc::new(rule_for)).unwrap();
        egress::set_sink(Arc::new(|exchange, _| {
            recorded().lock().unwrap().push(exchange)
        }))
        .unwrap();
    });
}

fn exchange_for(purpose: &str) -> Exchange {
    recorded()
        .lock()
        .unwrap()
        .iter()
        .find(|exchange| exchange.purpose == purpose)
        .cloned()
        .unwrap_or_else(|| panic!("no exchange recorded for {purpose}"))
}

#[test]
fn a_second_gate_and_a_second_sink_are_refused() {
    install_hooks();

    let gate = egress::set_gate(Arc::new(|_| Decision::Direct.into()));
    let sink = egress::set_sink(Arc::new(|_, _| ()));

    assert!(gate.is_err() && sink.is_err());
}

#[test]
fn a_stand_in_never_hears_a_call_the_gate_blocks() {
    install_hooks();
    fake::serve("http://blocked.test", Arc::new(|_| "answered".into()));

    let blocked = Fetch::new()
        .purpose("test-blocked")
        .get("http://blocked.test/");

    assert_eq!(
        blocked.unwrap_err().to_string(),
        format!("{BLOCKED}: the test says no")
    );
}

#[test]
fn a_blocked_call_fails_before_curl_and_is_recorded_without_its_path() {
    install_hooks();

    let err = Fetch::new()
        .purpose("test-blocked")
        .get("https://tracker.example/announce?passkey=s3cret")
        .unwrap_err()
        .to_string();

    assert!(err.contains(BLOCKED), "{err}");
    let exchange = exchange_for("test-blocked");
    assert_eq!(exchange.route, Route::Blocked);
    assert_eq!(
        (exchange.host.as_str(), exchange.port),
        ("tracker.example", 443)
    );
    assert_eq!(exchange.rule.as_deref(), Some("r-block"));
    assert_eq!(exchange.status, None);
    assert_eq!((exchange.bytes_in, exchange.bytes_out), (0, 0));
    assert!(!exchange.error.unwrap().contains("s3cret"));
}

#[test]
fn a_url_the_gate_cannot_read_is_blocked() {
    install_hooks();

    let err = Fetch::new()
        .purpose("test-userinfo")
        .get("http://user:pw@127.0.0.1:9/")
        .unwrap_err()
        .to_string();

    assert!(err.contains(BLOCKED), "{err}");
    assert_eq!(exchange_for("test-userinfo").route, Route::Blocked);
}

#[test]
fn a_direct_call_is_recorded_with_its_status_and_sizes() {
    install_hooks();
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", r#"{"ok":true}"#);

    let response = Fetch::new()
        .purpose("test-direct")
        .post_json(&url, &serde_json::json!({ "a": 1 }))
        .unwrap();

    server.join().unwrap();
    assert_eq!(response.status, 200);
    let exchange = exchange_for("test-direct");
    assert_eq!(exchange.route, Route::Direct);
    assert_eq!(exchange.method, "POST");
    assert_eq!(exchange.host, "127.0.0.1");
    assert_eq!(exchange.status, Some(200));
    assert_eq!(exchange.bytes_in, 11);
    assert_eq!(exchange.bytes_out, 7);
    assert_eq!(exchange.rule.as_deref(), Some("r-direct"));
    assert_eq!(exchange.error, None);
}

#[test]
fn the_gates_proxy_carries_the_call_instead_of_a_direct_connection() {
    install_hooks();
    let (url, _server) = one_shot_server("HTTP/1.1 200 OK", "direct");

    let outcome = Fetch::new().purpose("test-proxied").max_time(5).get(&url);

    assert!(outcome.is_err());
    let exchange = exchange_for("test-proxied");
    assert_eq!(exchange.route, Route::Proxy);
    assert_eq!(exchange.status, None);
    assert!(exchange.error.is_some());
}

#[test]
fn a_download_lands_in_its_file_and_records_the_file_size() {
    install_hooks();
    let dir = kroma_testing::temp_dir("egress-download");
    let dest = dir.path().join("theme.mp3");
    let (url, server) = one_shot_server("HTTP/1.1 200 OK", "ID3-not-really-audio");

    let response = Fetch::new()
        .purpose("test-download")
        .download(&url, &dest)
        .unwrap();

    let request = text(&server.join().unwrap());
    assert!(request.starts_with("GET / "), "{request}");
    assert_eq!(response.status, 200);
    assert!(response.body.is_empty());
    assert_eq!(std::fs::read(&dest).unwrap(), b"ID3-not-really-audio");
    assert_eq!(exchange_for("test-download").bytes_in, 20);
}

struct Tunnel {
    username: String,
    password: String,
    target: String,
    request: Vec<u8>,
}

fn read_exactly(stream: &mut TcpStream, len: usize) -> Vec<u8> {
    let mut bytes = vec![0; len];
    stream.read_exact(&mut bytes).unwrap();
    bytes
}

fn read_prefixed(stream: &mut TcpStream) -> String {
    let len = read_exactly(stream, 1)[0];
    String::from_utf8(read_exactly(stream, usize::from(len))).unwrap()
}

fn answering(response: &'static str) -> impl FnOnce(TcpStream) -> Vec<u8> + Send + 'static {
    move |mut stream| {
        let request = read_request(&mut stream);
        stream.write_all(response.as_bytes()).unwrap();
        request
    }
}

#[expect(
    clippy::disallowed_methods,
    reason = "the test's own device, on loopback"
)]
fn reaching(server: String) -> impl FnOnce(TcpStream) -> Vec<u8> + Send + 'static {
    move |stream| {
        let server = TcpStream::connect(server).unwrap();
        std::thread::scope(|threads| {
            threads.spawn(|| {
                let _ = std::io::copy(&mut &stream, &mut &server);
                let _ = server.shutdown(Shutdown::Write);
            });
            let _ = std::io::copy(&mut &server, &mut &stream);
        });
        Vec::new()
    }
}

fn socks_gateway(
    beyond: impl FnOnce(TcpStream) -> Vec<u8> + Send + 'static,
) -> (Gateway, JoinHandle<Tunnel>) {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let gateway = Gateway {
        address: listener.local_addr().unwrap().to_string(),
        credential: "module-token".into(),
    };
    let tunnel = std::thread::spawn(move || {
        let (mut stream, _) = listener.accept().unwrap();
        let greeting = read_exactly(&mut stream, 2);
        read_exactly(&mut stream, usize::from(greeting[1]));
        stream.write_all(&[5, 2]).unwrap();
        read_exactly(&mut stream, 1);
        let username = read_prefixed(&mut stream);
        let password = read_prefixed(&mut stream);
        stream.write_all(&[1, 0]).unwrap();
        read_exactly(&mut stream, 4);
        let host = read_prefixed(&mut stream);
        let port = read_exactly(&mut stream, 2);
        stream.write_all(&[5, 0, 0, 1, 127, 0, 0, 1, 0, 0]).unwrap();
        Tunnel {
            username,
            password,
            target: format!("{host}:{}", u16::from_be_bytes([port[0], port[1]])),
            request: beyond(stream),
        }
    });
    (gateway, tunnel)
}

#[test]
fn a_carried_call_reaches_its_server_through_the_gateway_with_its_body() {
    let created = "HTTP/1.1 201 Created\r\ncontent-length: 2\r\n\r\n{}";
    let (gateway, tunnel) = socks_gateway(answering(created));
    let body = br#"{"title":"Dune"}"#;

    let response = Fetch::new()
        .carry(
            &gateway,
            "indexer.public",
            "POST",
            "http://catalog.test/notes",
            body,
        )
        .unwrap();

    let tunnel = tunnel.join().unwrap();
    assert_eq!(response.status, 201);
    assert_eq!(tunnel.username, "indexer.public");
    assert_eq!(tunnel.password, "module-token");
    assert_eq!(tunnel.target, "catalog.test:80");
    assert!(text(&tunnel.request).starts_with("POST /notes "));
    assert!(tunnel.request.ends_with(body));
}

#[test]
fn a_carried_call_without_a_body_sends_none() {
    let (gateway, tunnel) = socks_gateway(answering("HTTP/1.1 204 No Content\r\n\r\n"));

    let response = Fetch::new()
        .carry(
            &gateway,
            "indexer",
            "DELETE",
            "http://catalog.test/notes/1",
            b"",
        )
        .unwrap();

    let request = text(&tunnel.join().unwrap().request);
    assert_eq!(response.status, 204);
    assert!(request.starts_with("DELETE /notes/1 "));
    assert!(request.ends_with("\r\n\r\n"));
    assert!(!request.to_ascii_lowercase().contains("content-length"));
}

#[test]
fn a_carried_download_goes_through_the_gateway_to_its_file() {
    let (gateway, tunnel) =
        socks_gateway(answering("HTTP/1.1 200 OK\r\ncontent-length: 3\r\n\r\nabc"));
    let folder = kroma_testing::temp_dir("carried");
    let file = folder.path().join("abc");

    let response = Fetch::new()
        .carry_download(&gateway, "store", "http://catalog.test/abc", &file)
        .unwrap();

    let tunnel = tunnel.join().unwrap();
    assert_eq!((response.status, tunnel.username.as_str()), (200, "store"));
    assert!(text(&tunnel.request).starts_with("GET /abc "));
    assert_eq!(std::fs::read(file).unwrap(), b"abc");
}

#[test]
fn the_key_of_a_device_is_read_through_the_gateway() {
    let device = TlsDevice::serving(1);
    let at = device.url.replace("https://", "").replace("/api", "");
    let (gateway, tunnel) = socks_gateway(reaching(at));

    let shown = Fetch::new().carry_peer_key(&gateway, "lights", "https://bridge.test/api");

    let expected: PeerKey = device.key.parse().unwrap();
    assert_eq!(shown.unwrap(), expected);
    assert_eq!(tunnel.join().unwrap().target, "bridge.test:443");
}
