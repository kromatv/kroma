//! Who a relay does not serve, and what it cannot be made to do.
#![cfg(target_os = "linux")]
#![allow(clippy::disallowed_methods, reason = "a visitor connects to the relay")]

mod world;

use std::net::SocketAddr;
use std::time::Duration;

use axum::routing::post;
use axum::Router;
use base64::engine::general_purpose::URL_SAFE_NO_PAD;
use base64::Engine;
use kroma_pass::{Identity, Purpose};
use kroma_tunnel::{Refusal, ServerName, Standing};
use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::time::{sleep, timeout};
use tokio_rustls::client::TlsStream;
use world::{echoed, first_words, identity, now, pass, relay, server, Server, SOON, ZONE};

const NOBODY_BY_THAT_NAME: [u8; 7] = [21, 3, 3, 0, 2, 2, 112];

async fn stands(shown: String) -> Standing {
    let relay = relay(|_| {}).await;
    let server = server(relay.at, identity(3), shown).await;
    let standing = server.standing.borrow().clone();
    standing
}

fn signed_by(signer: &Identity, payload: &str) -> String {
    let signature = signer.sign(Purpose::Pass, &[payload.as_bytes()]);
    format!("v1.{}.{signature}", URL_SAFE_NO_PAD.encode(payload))
}

#[tokio::test(flavor = "multi_thread")]
async fn a_pass_out_of_date_or_that_the_service_did_not_sign_is_refused() {
    let key = identity(3);
    let old = pass(&key, json!({ "iat": now() - 7200, "exp": now() - 3600 }));
    let payload = json!({
        "lic": "one",
        "srv": key.public().to_string(),
        "iat": now(),
        "exp": now() + 60,
        "bps": null,
    });
    let own = signed_by(&key, &payload.to_string());

    for shown in [old, own, "v1.a.b".to_owned()] {
        assert_eq!(stands(shown).await, Standing::Refused(Refusal::Pass));
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn the_pass_of_another_server_opens_nothing() {
    let stolen = pass(&identity(9), json!({}));

    assert_eq!(stands(stolen).await, Standing::Refused(Refusal::Key));
}

async fn told(relay: &world::Running, said: &[u8]) -> Vec<u8> {
    let mut stream = TcpStream::connect(relay.at).await.unwrap();
    stream.write_all(said).await.unwrap();
    let mut heard = Vec::new();
    let _ = timeout(SOON, stream.read_to_end(&mut heard)).await.unwrap();
    heard
}

#[tokio::test(flavor = "multi_thread")]
async fn a_name_nobody_answers_to_is_told_so_in_tls() {
    let relay = relay(|_| {}).await;
    let mut stream = TcpStream::connect(relay.at).await.unwrap();
    let host = ServerName::of(&identity(8).public()).host(ZONE);

    stream.write_all(&first_words(&host)).await.unwrap();
    let mut heard = Vec::new();
    timeout(SOON, stream.read_to_end(&mut heard))
        .await
        .unwrap()
        .unwrap();

    assert_eq!(heard, NOBODY_BY_THAT_NAME);
}

#[tokio::test(flavor = "multi_thread")]
async fn somebody_who_speaks_neither_language_hears_nothing_back() {
    let relay = relay(|_| {}).await;

    assert_eq!(told(&relay, b"GET / HTTP/1.1\r\n\r\n").await, b"");
    assert_eq!(
        told(&relay, b"KROMA/T9 and then some more bytes").await,
        b""
    );
}

async fn challenged(relay: SocketAddr, key: &Identity) -> (TcpStream, [u8; 33]) {
    let mut stream = TcpStream::connect(relay).await.unwrap();
    let pass = pass(key, json!({}));
    let length = u16::try_from(pass.len()).unwrap().to_be_bytes();
    let hello = [b"KROMA/T1", &[7; 32][..], &length, pass.as_bytes()].concat();
    stream.write_all(&hello).await.unwrap();
    let mut asked = [0; 33];
    stream.read_exact(&mut asked).await.unwrap();
    (stream, asked)
}

#[tokio::test(flavor = "multi_thread")]
async fn a_server_that_leaves_before_it_proves_its_key_is_told_nothing_more() {
    let relay = relay(|_| {}).await;
    let (mut stream, _) = challenged(relay.at, &identity(3)).await;

    stream.shutdown().await.unwrap();

    let closed = timeout(SOON, stream.read(&mut [0; 1])).await.unwrap();
    assert_eq!(closed.unwrap(), 0);
}

#[tokio::test(flavor = "multi_thread")]
async fn a_server_that_speaks_while_it_waits_loses_its_connection() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let (mut stream, asked) = challenged(relay.at, &key).await;
    let signed = key.answer(world::NAME, &asked[1..]);
    let length = u16::try_from(signed.len()).unwrap().to_be_bytes();
    stream
        .write_all(&[&length, signed.as_bytes()].concat())
        .await
        .unwrap();
    assert_eq!(stream.read_u8().await.unwrap(), 0);

    stream.write_all(b"!").await.unwrap();

    let closed = timeout(SOON, stream.read(&mut [0; 1])).await.unwrap();
    assert!(matches!(closed, Ok(0) | Err(_)));
}

async fn let_in(server: &Server, tail: u8, relay: SocketAddr) -> TlsStream<TcpStream> {
    let asked = async {
        loop {
            match server.visited_from(tail, relay).await {
                Ok(session) => return session,
                Err(_) => sleep(Duration::from_millis(20)).await,
            }
        }
    };
    timeout(SOON, asked).await.unwrap()
}

#[tokio::test(flavor = "multi_thread")]
async fn one_address_takes_so_many_places_and_the_servers_connections_none() {
    let relay = relay(|config| config.most_each = 2).await;
    let key = identity(3);
    let server = server(relay.at, key.clone(), pass(&key, json!({}))).await;

    let mut first = let_in(&server, 2, relay.at).await;
    let second = let_in(&server, 2, relay.at).await;

    assert!(server.visited_from(2, relay.at).await.is_err());
    let _elsewhere = let_in(&server, 3, relay.at).await;
    drop(second);
    let_in(&server, 2, relay.at).await;
    assert_eq!(echoed(&mut first, b"hello").await, b"hello");
}

#[tokio::test(flavor = "multi_thread")]
async fn one_server_takes_so_many_visitors_and_leaves_room_for_the_others() {
    let relay = relay(|config| config.most_visitors = 2).await;
    let (key, other) = (identity(3), identity(4));
    let crowded = server(relay.at, key.clone(), pass(&key, json!({}))).await;
    let quiet = pass(&other, json!({ "lic": "two" }));
    let quiet = server(relay.at, other.clone(), quiet).await;

    let mut first = let_in(&crowded, 2, relay.at).await;
    let second = let_in(&crowded, 2, relay.at).await;

    assert!(crowded.visited(relay.at).await.is_err());
    assert!(quiet.visited(relay.at).await.is_ok());
    drop(second);
    let_in(&crowded, 2, relay.at).await;
    assert_eq!(echoed(&mut first, b"hello").await, b"hello");
}

#[tokio::test(flavor = "multi_thread")]
async fn a_pass_that_runs_out_sends_the_server_away_and_the_next_one_is_let_in() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let short = pass(&key, json!({ "exp": now() + 2 }));
    let mut server = server(relay.at, key.clone(), short).await;
    assert_eq!(*server.standing.borrow(), Standing::Open);

    let out = |standing: &Standing| *standing == Standing::Refused(Refusal::Pass);
    timeout(SOON, server.standing.wait_for(out))
        .await
        .unwrap()
        .unwrap();
    server.pass.send_replace(pass(&key, json!({})));

    let open = |standing: &Standing| *standing == Standing::Open;
    timeout(SOON, server.standing.wait_for(open))
        .await
        .unwrap()
        .unwrap();
    assert!(server.visited(relay.at).await.is_ok());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_server_whose_licence_is_blocked_is_sent_away_and_not_let_in_again() {
    let blocks = json!({ "limits": [{ "lic": "one", "bps": null, "blocked": true }] }).to_string();
    let service = Router::new().route("/", post(async || blocks));
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let reports = format!("http://{}", listener.local_addr().unwrap());
    tokio::spawn(async { axum::serve(listener, service).await });
    let relay = relay(|config| config.reports = Some(reports)).await;
    let key = identity(3);

    let mut server = server(relay.at, key.clone(), pass(&key, json!({}))).await;

    let out = |standing: &Standing| *standing == Standing::Refused(Refusal::Blocked);
    timeout(SOON, server.standing.wait_for(out))
        .await
        .unwrap()
        .unwrap();
}
