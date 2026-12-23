//! No one address may take a whole server's room from everybody else.
#![allow(clippy::disallowed_methods, reason = "connects to the relay it started")]

mod world;

use std::net::SocketAddr;

use serde_json::json;
use tokio::net::{TcpSocket, TcpStream};
use tokio_rustls::client::TlsStream;
use world::*;

fn from(tail: u8) -> TcpSocket {
    let socket = TcpSocket::new_v4().unwrap();
    socket
        .bind(format!("127.0.0.{tail}:0").parse().unwrap())
        .unwrap();
    socket
}

async fn held(relay: SocketAddr, server: &Server, tail: u8) -> Option<TlsStream<TcpStream>> {
    let stream = from(tail).connect(relay).await.ok()?;
    let mut session = server.visited_over(stream).await.ok()?;
    (echoed(&mut session, b"x").await == b"x").then_some(session)
}

#[tokio::test]
async fn one_address_gets_only_its_share_of_a_server() {
    let running = relay(|config| {
        config.most_visitors = 6;
        config.most_each_visitor = 2;
    })
    .await;
    let at = running.at;
    let server = server(at, identity(9), pass(&identity(9), json!({}))).await;

    let first = held(at, &server, 2).await;
    let second = held(at, &server, 2).await;

    assert!(first.is_some() && second.is_some(), "its own share is let in");
    assert!(held(at, &server, 2).await.is_none(), "a third from that address is turned away");
    assert!(held(at, &server, 3).await.is_some(), "another address still gets in");
}
