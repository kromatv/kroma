mod domain;

use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::ConnectInfo;
use axum::routing::get;
use axum::Router;
use kroma_engine::services::jobs::now_ms;
use kroma_engine::services::relay::RelayRoute;
use kroma_engine::services::server_key::{identity, RELAY_SETTING, SEED_SETTING};
use kroma_pass::Identity;
use kroma_tunnel::{Introduction, Knock, Refusal, ServerName};
use serde_json::{json, Value};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::task::JoinSet;
use tokio::time::timeout;
use tokio_rustls::rustls::crypto::aws_lc_rs::default_provider;
use tokio_rustls::rustls::pki_types::{CertificateDer, ServerName as Host};
use tokio_rustls::rustls::{ClientConfig, RootCertStore};
use tokio_rustls::TlsConnector;

use crate::api::test_support::{store_settings, test_app, TestApp};

const ZONE: &str = "kroma.test";
const CHOSEN: &str = "max.kroma.test";
const VISITOR: &str = "81.2.69.160:51000";
const SOON: Duration = Duration::from_secs(8);

/// A server on its way to a relay the test plays the part of.
struct Fixture {
    app: TestApp,
    relay: TcpListener,
    key: Identity,
    host: String,
    signed: CertificateDer<'static>,
    kept: JoinSet<()>,
}

fn who() -> Router {
    let seen = |ConnectInfo(from): ConnectInfo<SocketAddr>| async move { from.to_string() };
    Router::new().route("/who", get(seen))
}

fn certified(app: &TestApp, host: &str) -> CertificateDer<'static> {
    certified_in(app, "relay", host)
}

fn certified_in(app: &TestApp, folder: &str, host: &str) -> CertificateDer<'static> {
    let signed = rcgen::generate_simple_self_signed([host.to_owned()]).unwrap();
    let folder = app.state.config.tls_dir().join(folder);
    std::fs::create_dir_all(&folder).unwrap();
    let kept = json!({
        "subject": host,
        "signedAtMs": now_ms(),
        "chain": signed.cert.pem(),
        "key": signed.signing_key.serialize_pem(),
    });
    std::fs::write(folder.join("public.json"), kept.to_string()).unwrap();
    signed.cert.der().clone()
}

fn host_of(app: &TestApp) -> String {
    let key = identity(&app.state.settings, &app.state.db).unwrap();
    ServerName::of(&key.public()).host(ZONE)
}

impl Fixture {
    async fn new() -> Self {
        let app = test_app();
        let signed = certified(&app, &host_of(&app));
        Self::showing(app, signed).await
    }

    async fn showing(app: TestApp, signed: CertificateDer<'static>) -> Self {
        Self {
            relay: TcpListener::bind("127.0.0.1:0").await.unwrap(),
            key: Identity::from_seed(&[4; 32]).unwrap(),
            signed,
            kept: super::keep(&app.state, who()),
            host: host_of(&app),
            app,
        }
    }

    fn relay_at(&self, listener: &TcpListener, name: &str) -> Value {
        let address = listener.local_addr().unwrap().to_string();
        json!({ "name": name, "address": address, "key": self.key.public(), "sealed": true })
    }

    fn led_by(&self, pass: &str, relays: Vec<Value>) {
        let way = json!({ "pass": pass, "zone": ZONE, "relays": relays });
        store_settings(&self.app, &[(RELAY_SETTING, way)]);
    }

    fn led(&self) {
        self.led_by("a pass", vec![self.relay_at(&self.relay, "eu1")]);
    }

    fn led_as(&self, host: &str, pass: &str) {
        let relays = [self.relay_at(&self.relay, "eu1")];
        let way = json!({ "pass": pass, "zone": ZONE, "host": host, "relays": relays });
        store_settings(&self.app, &[(RELAY_SETTING, way)]);
    }

    async fn answers_at(&self, host: &str) {
        let address = format!("https://{host}");
        self.becomes(|route| *route == RelayRoute::Connected { address: address.clone() })
            .await;
    }

    async fn knocks(&self, (relay, name): (&TcpListener, &str)) -> (TcpStream, Knock) {
        let (mut stream, _) = timeout(SOON, relay.accept()).await.unwrap().unwrap();
        let knock = Knock::read(&mut stream, (name, &self.key)).await.unwrap();
        (stream, knock)
    }

    async fn welcomed(&self) -> (TcpStream, Knock) {
        let (mut stream, mut knock) = self.knocks((&self.relay, "eu1")).await;
        knock.proof(&mut stream).await.unwrap();
        knock.welcome(&mut stream).await.unwrap();
        (stream, knock)
    }

    async fn welcomed_with(&self, pass: &str) -> TcpStream {
        loop {
            let (mut stream, _) = timeout(SOON, self.relay.accept()).await.unwrap().unwrap();
            let knock = Knock::read(&mut stream, ("eu1", &self.key)).await;
            let Some(mut knock) = knock.ok().filter(|knock| knock.pass == pass) else {
                continue;
            };
            knock.proof(&mut stream).await.unwrap();
            knock.welcome(&mut stream).await.unwrap();
            return stream;
        }
    }

    async fn brings(&self, from: &str) -> TcpStream {
        let (mut stream, mut knock) = self.welcomed().await;
        let visitor = Introduction {
            from: from.parse().unwrap(),
            first: Default::default(),
        };
        knock.introduce(&mut stream, (&visitor, &self.key)).await.unwrap();
        stream
    }

    async fn asks(&self, stream: TcpStream) -> std::io::Result<String> {
        self.asks_for(&self.host, &self.signed, stream).await
    }

    async fn asks_for(
        &self,
        name: &str,
        signed: &CertificateDer<'static>,
        stream: TcpStream,
    ) -> std::io::Result<String> {
        let mut trusted = RootCertStore::empty();
        trusted.add(signed.clone()).unwrap();
        let client = ClientConfig::builder_with_provider(Arc::new(default_provider()))
            .with_safe_default_protocol_versions()
            .unwrap()
            .with_root_certificates(trusted)
            .with_no_client_auth();
        let host = Host::try_from(name.to_owned()).unwrap();
        let mut session = TlsConnector::from(Arc::new(client)).connect(host, stream).await?;
        let asked = format!("GET /who HTTP/1.1\r\nhost: {}\r\nconnection: close\r\n\r\n", name);
        session.write_all(asked.as_bytes()).await?;
        let mut answer = String::new();
        session.read_to_string(&mut answer).await?;
        Ok(answer)
    }

    async fn becomes(&self, expected: impl Fn(&RelayRoute) -> bool) -> RelayRoute {
        let looking = async {
            loop {
                let route = self.app.state.relay.route();
                if expected(&route) {
                    return route;
                }
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        };
        timeout(SOON, looking).await.expect("the route the test waits for")
    }
}

async fn closes(mut stream: TcpStream) -> bool {
    matches!(timeout(SOON, stream.read(&mut [0; 1])).await, Ok(Ok(0) | Err(_)))
}

#[tokio::test]
async fn a_visitor_reaches_this_server_under_its_name_and_their_own_address() {
    let f = Fixture::new().await;
    f.led();

    let answer = f.asks(f.brings(VISITOR).await).await.unwrap();

    assert!(answer.starts_with("HTTP/1.1 200"), "{answer}");
    assert!(answer.ends_with(VISITOR), "{answer}");
    let address = format!("https://{}", f.host);
    assert!(f.app.state.direct.origins().contains(&address));
    f.becomes(|route| *route == RelayRoute::Connected { address: address.clone() })
        .await;
}

#[tokio::test]
async fn a_visitor_said_to_come_from_inside_the_house_is_turned_away() {
    let f = Fixture::new().await;
    f.led();

    for inside in ["192.168.1.20:51000", "127.0.0.1:51000", "[fd00::4]:51000"] {
        assert!(f.asks(f.brings(inside).await).await.is_err(), "{inside}");
    }

    assert!(f.asks(f.brings(VISITOR).await).await.is_ok());
}

#[tokio::test]
async fn nothing_is_shown_without_a_certificate_and_the_reason_is_told() {
    let app = test_app();
    let elsewhere = certified(&app, "another.kroma.test");
    let f = Fixture::showing(app, elsewhere).await;
    f.led();

    let refused = f.asks(f.brings(VISITOR).await).await;

    assert!(refused.is_err());
    let told = f
        .becomes(|route| matches!(route, RelayRoute::Unsigned { why: Some(_), .. }))
        .await;
    let RelayRoute::Unsigned { why: Some(why), .. } = told else {
        panic!("{told:?}");
    };
    assert!(why.contains("the certificate authority"), "{why}");
}

#[tokio::test]
async fn a_refusal_of_the_relay_is_told_and_the_next_pass_is_shown_at_once() {
    let f = Fixture::new().await;
    f.led();
    for _ in 0..8 {
        let (mut stream, mut knock) = f.knocks((&f.relay, "eu1")).await;
        knock.refuse(&mut stream, Refusal::Blocked).await.unwrap();
    }
    f.becomes(|route| matches!(route, RelayRoute::Refused { why: Refusal::Blocked, .. }))
        .await;

    f.led_by("a new pass", vec![f.relay_at(&f.relay, "eu1")]);
    let (_, knock) = f.knocks((&f.relay, "eu1")).await;

    assert_eq!(knock.pass, "a new pass");
}

#[tokio::test]
async fn another_relay_is_added_and_the_first_keeps_its_connections() {
    let f = Fixture::new().await;
    let second = TcpListener::bind("127.0.0.1:0").await.unwrap();
    f.led();
    let (mut waiting, _) = f.welcomed().await;
    let both = vec![f.relay_at(&f.relay, "eu1"), f.relay_at(&second, "eu2")];

    f.led_by("a pass", both);
    let (_, knock) = f.knocks((&second, "eu2")).await;

    assert_eq!(knock.pass, "a pass");
    let still = timeout(Duration::from_millis(300), waiting.read(&mut [0; 1])).await;
    assert!(still.is_err(), "the first relay's connection was closed");
}

#[tokio::test]
async fn a_server_given_another_name_comes_back_to_the_relay_under_it() {
    let app = test_app();
    let signed = certified(&app, CHOSEN);
    let f = Fixture::showing(app, signed).await;
    f.led();
    let (waiting, _) = f.welcomed().await;

    f.led_as(CHOSEN, "with a name");

    assert!(closes(waiting).await);
    let _back = f.welcomed_with("with a name").await;
    f.answers_at(CHOSEN).await;
}

#[tokio::test]
async fn a_server_whose_name_was_taken_back_goes_by_its_own_again() {
    let f = Fixture::new().await;
    f.led_as(CHOSEN, "with a name");
    let (waiting, _) = f.welcomed().await;

    f.led();

    assert!(closes(waiting).await);
    let _back = f.welcomed_with("a pass").await;
    f.answers_at(&f.host).await;
}

#[tokio::test]
async fn a_relay_that_says_nothing_does_not_hide_the_one_that_answers() {
    let f = Fixture::new().await;
    let silent = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let both = vec![f.relay_at(&silent, "eu2"), f.relay_at(&f.relay, "eu1")];

    f.led_by("a pass", both);
    let _waiting = f.welcomed().await;

    f.becomes(|route| matches!(route, RelayRoute::Connected { .. })).await;
}

#[tokio::test]
async fn a_server_given_no_relay_any_more_closes_what_it_had() {
    let f = Fixture::new().await;
    f.led();
    let (waiting, _) = f.welcomed().await;

    store_settings(&f.app, &[(RELAY_SETTING, Value::Null)]);

    assert!(closes(waiting).await);
    f.becomes(|route| *route == RelayRoute::Off).await;
}

#[tokio::test]
async fn a_setting_that_makes_no_sense_is_no_relay() {
    let f = Fixture::new().await;
    f.led();
    let (waiting, _) = f.welcomed().await;

    store_settings(&f.app, &[(RELAY_SETTING, json!({ "pass": 12 }))]);

    assert!(closes(waiting).await);
    f.becomes(|route| *route == RelayRoute::Off).await;
}

#[tokio::test]
async fn a_server_whose_key_is_damaged_waits_at_no_relay_and_asks_for_no_certificate() {
    let app = test_app();
    let state = &app.state;
    state.settings.set_internal(&state.db, SEED_SETTING, json!("abcd")).unwrap();
    std::fs::write(state.config.tls_dir(), "a file in the way of the certificates").unwrap();
    let mut kept = super::keep(state, who());

    let ended = timeout(SOON, async { (kept.join_next().await, kept.join_next().await) }).await;

    assert!(ended.is_ok());
    assert_eq!(state.relay.route(), RelayRoute::Off);
}

#[tokio::test]
async fn the_connections_end_with_the_server() {
    let mut f = Fixture::new().await;
    f.led();
    let (waiting, _) = f.welcomed().await;

    f.kept.shutdown().await;

    assert!(closes(waiting).await);
}
