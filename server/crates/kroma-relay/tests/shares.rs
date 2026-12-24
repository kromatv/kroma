//! A full relay and a full server still have room for somebody who holds less.
#![allow(clippy::disallowed_methods, reason = "connects to the relay it started")]

mod world;

use std::io;
use std::net::SocketAddr;

use serde_json::json;
use tokio::io::AsyncReadExt;
use tokio::net::{TcpSocket, TcpStream};
use tokio::time::timeout;
use tokio_rustls::client::TlsStream;
use world::*;

const CROWD: [u8; 4] = [127, 0, 1, 1];
const NEWCOMER: [u8; 4] = [127, 0, 2, 1];

async fn from(address: [u8; 4], relay: SocketAddr) -> io::Result<TcpStream> {
    let socket = TcpSocket::new_v4()?;
    socket.bind((address, 0).into())?;
    socket.connect(relay).await
}

async fn visited(
    server: &Server,
    address: [u8; 4],
    relay: SocketAddr,
) -> io::Result<TlsStream<TcpStream>> {
    server.visited_over(from(address, relay).await?).await
}

async fn is_closed(stream: &mut (impl AsyncReadExt + Unpin)) -> bool {
    let heard = timeout(SOON, stream.read(&mut [0])).await;
    matches!(heard, Ok(Ok(0) | Err(_)))
}

#[tokio::test]
async fn a_full_server_makes_room_for_a_newcomer_and_the_others_go_on() {
    let relay = relay(|config| config.most_visitors = 3).await;
    let key = identity(3);
    let server = server(relay.at, key.clone(), pass(&key, json!({}))).await;
    let mut crowd = Vec::new();
    for _ in 0..3 {
        crowd.push(visited(&server, CROWD, relay.at).await.unwrap());
    }

    let mut newcomer = visited(&server, NEWCOMER, relay.at).await.unwrap();

    assert_eq!(echoed(&mut newcomer, b"hello").await, b"hello");
    assert!(is_closed(&mut crowd.pop().unwrap()).await);
    for session in &mut crowd {
        assert_eq!(echoed(session, b"still here").await, b"still here");
    }
    assert!(visited(&server, CROWD, relay.at).await.is_err());
}

#[tokio::test]
async fn a_relay_full_of_silent_connections_still_brings_a_newcomer_to_a_server() {
    let relay = relay(|config| config.most = 20).await;
    let key = identity(4);
    let server = server(relay.at, key.clone(), pass(&key, json!({}))).await;
    let mut crowd = Vec::new();
    for _ in 0..20 {
        crowd.push(from(CROWD, relay.at).await.unwrap());
    }

    let mut newcomer = visited(&server, NEWCOMER, relay.at).await.unwrap();

    assert_eq!(echoed(&mut newcomer, b"hello").await, b"hello");
    assert!(is_closed(&mut crowd[19]).await);
    let first = crowd[0].try_read(&mut [0]);
    assert_eq!(first.unwrap_err().kind(), io::ErrorKind::WouldBlock);
}
