//! A web server that shares the relay's port.
#![cfg(target_os = "linux")]
#![allow(clippy::disallowed_methods, reason = "a visitor connects to the relay")]

mod world;

use std::net::SocketAddr;

use kroma_relay::Beside;
use rustls::pki_types::CertificateDer;
use serde_json::json;
use tokio::io::AsyncReadExt;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::mpsc;
use tokio::time::timeout;
use world::{answer, certified, echoed, identity, opened, pass, relay, server, Running, SOON};

const HOST: &str = "demo.example.org";

struct Site {
    beside: Beside,
    certificate: CertificateDer<'static>,
    introduced: mpsc::UnboundedReceiver<String>,
}

async fn site() -> Site {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = listener.local_addr().unwrap();
    let (certificate, acceptor) = certified(HOST);
    let (tell, introduced) = mpsc::unbounded_channel();
    tokio::spawn(async move {
        while let Ok((mut stream, _)) = listener.accept().await {
            let _ = tell.send(line(&mut stream).await);
            tokio::spawn(answer(acceptor.clone(), stream));
        }
    });
    Site {
        beside: Beside {
            host: HOST.into(),
            at,
        },
        certificate,
        introduced,
    }
}

async fn line(stream: &mut TcpStream) -> String {
    let mut said = String::new();
    while !said.ends_with('\n') {
        said.push(char::from(stream.read_u8().await.unwrap()));
    }
    said
}

async fn sharing_with(beside: &Beside) -> Running {
    relay(|config| config.beside = vec![beside.clone()]).await
}

#[tokio::test(flavor = "multi_thread")]
async fn a_visitor_of_the_site_speaks_to_it_and_it_learns_where_they_come_from() {
    let mut site = site().await;
    let relay = sharing_with(&site.beside).await;
    let stream = TcpStream::connect(relay.at).await.unwrap();
    let from: SocketAddr = stream.local_addr().unwrap();

    let mut session = opened(stream, HOST, &site.certificate).await.unwrap();
    let page = vec![7; 3_000_000];
    let heard = echoed(&mut session, &page).await;

    assert!(heard == page);
    let door = relay.at.port();
    assert_eq!(
        site.introduced.recv().await.unwrap(),
        format!("PROXY TCP4 127.0.0.1 127.0.0.1 {} {door}\r\n", from.port())
    );
}

#[tokio::test(flavor = "multi_thread")]
async fn the_servers_behind_the_relay_are_reached_as_before() {
    let mut site = site().await;
    let relay = sharing_with(&site.beside).await;
    let key = identity(3);
    let server = server(relay.at, key.clone(), pass(&key, json!({}))).await;

    let mut session = server.visited(relay.at).await.unwrap();

    assert_eq!(echoed(&mut session, b"hello").await, b"hello");
    assert!(site.introduced.try_recv().is_err());
}

#[tokio::test(flavor = "multi_thread")]
async fn a_site_that_is_down_closes_the_door_on_its_visitor() {
    let gone = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = gone.local_addr().unwrap();
    drop(gone);
    let relay = sharing_with(&Beside {
        host: HOST.into(),
        at,
    })
    .await;
    let stream = TcpStream::connect(relay.at).await.unwrap();
    let (certificate, _) = certified(HOST);

    let session = timeout(SOON, opened(stream, HOST, &certificate)).await;

    assert!(session.unwrap().is_err());
}
