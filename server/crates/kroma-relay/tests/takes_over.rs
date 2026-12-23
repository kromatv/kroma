//! One relay that takes over from another, and the visitors in between.
#![cfg(target_os = "linux")]
#![allow(clippy::disallowed_methods, reason = "a visitor connects to the relay")]

mod world;

use std::time::Duration;

use kroma_tunnel::ServerName;
use serde_json::json;
use tokio::io::AsyncWriteExt;
use tokio::net::TcpStream;
use tokio::time::{sleep, timeout};
use world::{echoed, first_words, identity, pass, relay, server, SOON, ZONE};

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
