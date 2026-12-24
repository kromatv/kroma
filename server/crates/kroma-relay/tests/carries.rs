//! What goes through a relay, and who it goes to.
#![cfg(target_os = "linux")]
#![allow(clippy::disallowed_methods, reason = "a visitor connects to the relay")]

mod world;

use kroma_tunnel::Standing;
use serde_json::json;
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpStream;
use tokio::time::timeout;
use world::{echoed, first_words, identity, pass, relay, server, server_that, SOON};

fn film(bytes: usize) -> Vec<u8> {
    (0..bytes).map(|at| (at * 31 % 251) as u8).collect()
}

#[tokio::test(flavor = "multi_thread")]
async fn a_visitor_speaks_to_the_server_itself_and_every_byte_arrives() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let mut server = server(relay.at, key.clone(), pass(&key, json!({}))).await;
    let stream = TcpStream::connect(relay.at).await.unwrap();
    let from = stream.local_addr().unwrap();

    let mut session = server.visited_over(stream).await.unwrap();
    let film = film(20_000_000);
    let heard = echoed(&mut session, &film).await;

    assert!(heard == film);
    assert_eq!(server.came_from.recv().await, Some(from));
}

#[tokio::test(flavor = "multi_thread")]
async fn a_server_from_before_the_seal_is_served_as_well() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let shown = pass(&key, json!({}));
    let server = server_that(false, relay.at, (key, shown)).await;

    let mut session = server.visited(relay.at).await.unwrap();

    assert_eq!(echoed(&mut session, b"hello").await, b"hello");
}

#[tokio::test(flavor = "multi_thread")]
async fn each_name_leads_to_its_own_server() {
    let relay = relay(|_| {}).await;
    let (one, other) = (identity(3), identity(4));
    let mut first = server(relay.at, one.clone(), pass(&one, json!({}))).await;
    let mut second = server(
        relay.at,
        other.clone(),
        pass(&other, json!({ "lic": "two" })),
    )
    .await;

    let mut session = second.visited(relay.at).await.unwrap();
    echoed(&mut session, b"hello").await;

    assert!(second.came_from.recv().await.is_some());
    assert!(first.came_from.try_recv().is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_name_that_was_chosen_leads_to_the_server_whose_pass_has_it() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let chosen = "max.example.net";
    let shown = pass(&key, json!({ "hosts": [chosen] }));
    let mut server = server(relay.at, key.clone(), shown).await;

    let mut visitor = TcpStream::connect(relay.at).await.unwrap();
    visitor.write_all(&first_words(chosen)).await.unwrap();

    let came_from = timeout(SOON, server.came_from.recv()).await.unwrap();
    assert_eq!(came_from, Some(visitor.local_addr().unwrap()));
}

#[tokio::test(flavor = "multi_thread")]
async fn many_visitors_at_once_are_more_than_wait_ahead_and_all_get_through() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let server = std::sync::Arc::new(server(relay.at, key.clone(), pass(&key, json!({}))).await);

    let visits: Vec<_> = (0..100)
        .map(|_| {
            let (server, at) = (server.clone(), relay.at);
            tokio::spawn(async move {
                let mut session = server.visited(at).await.unwrap();
                echoed(&mut session, &film(100_000)).await == film(100_000)
            })
        })
        .collect();

    for visit in visits {
        assert!(timeout(SOON, visit).await.unwrap().unwrap());
    }
}

#[tokio::test(flavor = "multi_thread")]
async fn the_last_word_of_each_side_reaches_the_other() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let server = server(relay.at, key.clone(), pass(&key, json!({}))).await;
    let mut session = server.visited(relay.at).await.unwrap();

    session.write_all(b"goodbye").await.unwrap();
    session.shutdown().await.unwrap();
    let mut heard = Vec::new();
    timeout(SOON, session.read_to_end(&mut heard))
        .await
        .unwrap()
        .unwrap();

    assert_eq!(heard, b"goodbye");
}

#[tokio::test(flavor = "multi_thread")]
async fn a_licence_goes_no_faster_than_its_pass_says() {
    let relay = relay(|_| {}).await;
    let key = identity(3);
    let limited = pass(&key, json!({ "bps": 40_000_000 }));
    let server = server(relay.at, key.clone(), limited).await;
    let mut session = server.visited(relay.at).await.unwrap();
    let started = std::time::Instant::now();

    echoed(&mut session, &film(5_000_000)).await;

    let took = started.elapsed().as_secs_f64();
    assert!(took > 0.9, "10 MB at 5 MB/s, 5 ahead: {took}");
}

#[tokio::test(flavor = "multi_thread")]
async fn a_relay_that_stops_sends_servers_away_and_lets_a_film_go_on() {
    let mut old = relay(|_| {}).await;
    let key = identity(3);
    let mut server = server(old.at, key.clone(), pass(&key, json!({}))).await;
    let mut session = server.visited(old.at).await.unwrap();

    old.stop();
    let away = |standing: &Standing| matches!(standing, Standing::Unreachable(_));
    timeout(SOON, server.standing.wait_for(away))
        .await
        .unwrap()
        .unwrap();

    assert_eq!(echoed(&mut session, b"still here").await, b"still here");
    assert!(!old.serving.is_finished());
    drop(session);
    timeout(SOON, old.serving).await.unwrap().unwrap();
}
