use std::sync::Mutex;

use axum::Router;
use axum::http::{HeaderMap, Method};
use kroma_module_host::NetworkAnswer;

use super::*;
use crate::asked::{Asked, Watch};

const REFUSED: &str = "not for you";

struct Refusing(Mutex<Vec<NetworkFlow>>);

impl NetworkPolicy for Refusing {
    fn decide(&self, _caller: &str, _ask: &NetworkAsk) -> NetworkAnswer {
        NetworkAnswer {
            action: NetworkAction::Block,
            proxy: None,
            rule: Some("the-rule".to_string()),
            reason: Some(REFUSED.to_string()),
            private_allowed: false,
        }
    }

    fn record_flows(&self, _caller: &str, flows: Vec<NetworkFlow>) {
        self.0.lock().unwrap().extend(flows);
    }
}

fn outside(dir: &Path) -> (Outside, Arc<Refusing>) {
    let network = Arc::new(Refusing(Mutex::default()));
    let outside = Outside {
        module: "tv.example.m".to_string(),
        token: "its-token".to_string(),
        host_socket: dir.join("host.sock"),
        gateway: Gateway {
            address: "127.0.0.1:1".to_string(),
            credential: String::new(),
        },
        network: network.clone(),
        no_network: false,
        roots: Vec::new(),
        watch: Watch::default(),
    };
    (outside, network)
}

fn fetch_of(url: &str) -> FetchRequest {
    FetchRequest {
        purpose: "probe".to_string(),
        method: "GET".to_string(),
        url: url.to_string(),
        headers: Vec::new(),
        body: Vec::new(),
        max_time_secs: 5,
        max_bytes: None,
        max_redirects: None,
        follow_redirects: true,
        public_only: false,
        https_only: false,
        sealed: false,
        http2: false,
        digest: None,
    }
}

fn header(name: &str, value: &str) -> Header {
    Header {
        name: name.to_string(),
        value: value.to_string(),
    }
}

async fn told(method: Method, headers: HeaderMap) -> String {
    let said = ["content-type", "authorization", "x-kept"].map(|name| {
        headers
            .get(name)
            .map_or("-", |value| value.to_str().unwrap())
    });
    format!("{method} {}", said.join(" "))
}

#[tokio::test(flavor = "multi_thread")]
async fn a_call_to_the_core_keeps_its_method_and_headers_and_carries_the_modules_own_token() {
    let dir = kroma_testing::temp_dir("outside-host");
    let (outside, _) = outside(dir.path());
    crate::testing::serve_on(Router::new().fallback(told), &outside.host_socket);
    let call = |method: &str| Request {
        method: method.to_string(),
        path: "/api/_host/settings".to_string(),
        headers: vec![
            header("Content-Type", "application/json"),
            header("Authorization", "Bearer another"),
            header("x-kept", "1"),
        ],
        body: b"{}".to_vec(),
    };

    let answers = ["GET", "POST"].map(|method| {
        let answer = tokio::task::block_in_place(|| outside.host_api(&call(method)));
        String::from_utf8(answer.unwrap().body).unwrap()
    });

    assert_eq!(answers[0], "GET - Bearer its-token 1");
    assert_eq!(answers[1], "POST application/json Bearer its-token 1");
}

#[test]
fn a_path_that_is_neither_the_cores_nor_a_peers_is_not_called() {
    let dir = kroma_testing::temp_dir("outside-path");
    let (outside, _) = outside(dir.path());
    let request = Request {
        method: "GET".to_string(),
        path: "/api/admin/users".to_string(),
        headers: Vec::new(),
        body: Vec::new(),
    };

    let refused = outside.host_api(&request).unwrap_err();

    assert_eq!(refused, "/api/admin/users is not the host's to answer");
}

#[test]
fn a_refused_call_is_journaled_with_its_reason_and_its_rule() {
    let dir = kroma_testing::temp_dir("outside-refused");
    let (outside, network) = outside(dir.path());

    let refused = outside
        .fetch(&fetch_of("https://example.com/x"))
        .unwrap_err();

    assert_eq!(refused, format!("{BLOCKED}: {REFUSED}"));
    assert_eq!(
        network.0.lock().unwrap().as_slice(),
        [NetworkFlow {
            purpose: "probe".to_string(),
            method: "GET".to_string(),
            host: "example.com".to_string(),
            port: 443,
            route: NetworkRoute::Blocked,
            error: Some(REFUSED.to_string()),
            rule: Some("the-rule".to_string()),
            ..NetworkFlow::default()
        }]
    );
}

#[test]
fn a_download_goes_only_to_a_folder_the_module_may_write_and_each_ask_is_heard() {
    let dir = kroma_testing::temp_dir("outside-download");
    let heard: Arc<Mutex<Vec<Asked>>> = Arc::default();
    let sink = heard.clone();
    let folder = |name: &str, writable: bool| {
        std::fs::create_dir(dir.path().join(name)).unwrap();
        Preopen {
            host: dir.path().join(name),
            guest: name.to_string(),
            writable,
        }
    };
    let (mut outside, _) = outside(dir.path());
    outside.roots = vec![folder("library", false), folder("own", true)];
    outside.watch = Watch::over(
        "tv.example.m",
        Some(Arc::new(move |_, asked| sink.lock().unwrap().push(asked))),
    );
    let paths = ["library/film.mkv", "own/film.mkv"]
        .map(|path| dir.path().join(path).to_string_lossy().into_owned());

    let refused = paths.each_ref().map(|path| {
        outside
            .download(&fetch_of("https://example.com/x"), path)
            .unwrap_err()
    });

    assert_eq!(
        refused,
        [
            format!("{} is not in a folder this module may write", paths[0]),
            format!("{BLOCKED}: {REFUSED}"),
        ]
    );
    let asked = |path: &String, granted| Asked::File {
        path: path.clone(),
        writing: true,
        granted,
    };
    assert_eq!(
        *heard.lock().unwrap(),
        [asked(&paths[0], false), asked(&paths[1], true)]
    );
}
