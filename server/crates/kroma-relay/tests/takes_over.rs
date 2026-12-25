//! One relay that takes over from another, and the visitors in between.
#![cfg(target_os = "linux")]
#![allow(clippy::disallowed_methods, reason = "a visitor connects to the relay")]

mod world;

use std::time::Duration;

use kroma_tunnel::{ServerName, Standing};
use serde_json::json;
use tokio::io::AsyncWriteExt;
use tokio::net::TcpStream;
use tokio::time::{sleep, timeout};
use world::{
    echoed, first_words, identity, listener, pass, relay, server, PATIENCE, SOON, ZONE,
};

const LET_IN: Duration = Duration::from_millis(50);

#[tokio::test(flavor = "multi_thread")]
async fn a_visitor_who_comes_before_their_server_does_waits_for_it() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let host = ServerName::of(&key.public()).host(ZONE);
    let mut visitor = TcpStream::connect(relay.at).await.unwrap();
    visitor.write_all(&first_words(&host)).await.unwrap();
    sleep(LET_IN).await;

    let mut server = server(relay.at, key.clone(), pass(&key, json!({}))).await;

    let came_from = timeout(SOON, server.came_from.recv()).await.unwrap();
    assert_eq!(came_from, Some(visitor.local_addr().unwrap()));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_visitor_let_in_just_before_the_relay_stops_still_reaches_their_server() {
    let mut relay = relay(|_| {}).await;
    let key = identity(3);
    let server = server(relay.at, key.clone(), pass(&key, json!({}))).await;
    let visitor = TcpStream::connect(relay.at).await.unwrap();
    sleep(LET_IN).await;

    relay.stop();
    sleep(LET_IN).await;
    let mut session = server.visited_over(visitor).await.unwrap();

    assert_eq!(echoed(&mut session, b"hello").await, b"hello");
}

#[tokio::test(flavor = "multi_thread")]
async fn a_relay_that_another_takes_over_from_lets_a_film_go_on() {
    let mut old = relay(|_| {}).await;
    let key = identity(3);
    let server = server(old.at, key.clone(), pass(&key, json!({}))).await;
    let mut session = server.visited(old.at).await.unwrap();
    let _next = listener(old.at);

    old.stop();
    sleep(PATIENCE.alone * 10).await;

    assert_eq!(echoed(&mut session, b"still here").await, b"still here");
    assert!(!old.serving.is_finished());
    drop(session);
    timeout(SOON, old.serving).await.unwrap().unwrap();
}

#[tokio::test(flavor = "multi_thread")]
async fn a_relay_nobody_takes_over_from_sends_servers_away_and_waits_for_no_film() {
    let mut relay = relay(|_| {}).await;
    let key = identity(3);
    let mut server = server(relay.at, key.clone(), pass(&key, json!({}))).await;
    let mut session = server.visited(relay.at).await.unwrap();
    echoed(&mut session, b"a film").await;

    relay.stop();
    timeout(SOON, relay.serving).await.unwrap().unwrap();

    let away = |standing: &Standing| matches!(standing, Standing::Unreachable(_));
    let sent = timeout(SOON, server.standing.wait_for(away)).await;
    assert!(sent.unwrap().is_ok());
}
