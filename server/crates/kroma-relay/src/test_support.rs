#![allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]

use std::sync::Arc;

use bytes::Bytes;
use kroma_pass::{Identity, Pass};
use tokio::net::{TcpListener, TcpStream};

use crate::config::Config;
use crate::crowd::Crowd;
use crate::door::Relay;
use crate::roll::Visitor;

pub(crate) async fn two_ends() -> (TcpStream, TcpStream) {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = listener.local_addr().unwrap();
    let near = TcpStream::connect(at).await.unwrap();
    (near, listener.accept().await.unwrap().0)
}

pub(crate) async fn visitor() -> Box<Visitor> {
    let (stream, _) = two_ends().await;
    let from = stream.peer_addr().unwrap();
    Box::new(Visitor {
        stream,
        from,
        first: Bytes::from_static(b"hello"),
        place: Crowd::new(1, 1).admit(from.ip()).unwrap(),
        room: None,
    })
}

pub(crate) fn relay() -> Arc<Relay> {
    Relay::new(&Config::of_a_test(), Identity::from_seed(&[2; 32]).unwrap())
}

pub(crate) fn pass(iat: u64) -> Pass {
    Pass {
        lic: "one".into(),
        srv: Identity::from_seed(&[3; 32]).unwrap().public(),
        iat,
        exp: iat + 24 * 3600,
        bps: None,
        hosts: vec![],
    }
}
