#![allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]

use kroma_pass::Identity;
use tokio::net::TcpListener;

use super::*;
use crate::crowd::Crowd;

async fn visitor() -> Box<Visitor> {
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let at = listener.local_addr().unwrap();
    let stream = TcpStream::connect(at).await.unwrap();
    Box::new(Visitor {
        stream,
        from: at,
        first: Bytes::from_static(b"hello"),
        _place: Crowd::new(1, 1).admit(at.ip()).unwrap(),
        room: None,
    })
}

fn name(seed: u8) -> ServerName {
    ServerName::of(&Identity::from_seed(&[seed; 32]).unwrap().public())
}

#[tokio::test]
async fn a_visitor_goes_to_the_connection_that_came_last_and_is_still_there() {
    let server = Server::with_room_for(1);
    let mut first = server.wait().unwrap();
    let mut second = server.wait().unwrap();
    drop(server.wait().unwrap());

    server.hand(visitor().await).await.unwrap();

    assert!(second.try_recv().is_ok());
    assert!(first.try_recv().is_err());
}

#[tokio::test]
async fn a_visitor_waits_for_the_next_connection() {
    let server = Arc::new(Server::with_room_for(1));
    let handing = tokio::spawn({
        let (server, visitor) = (server.clone(), visitor().await);
        async move { server.hand(visitor).await.is_ok() }
    });
    tokio::task::yield_now().await;

    let seat = server.wait().unwrap();

    assert_eq!(seat.await.unwrap().first, "hello");
    assert!(handing.await.unwrap());
}

#[tokio::test]
async fn a_visitor_nobody_comes_for_is_handed_back() {
    let visitor = visitor().await;
    tokio::time::pause();
    let started = Instant::now();

    let back = Server::with_room_for(1).hand(visitor).await;

    assert_eq!(back.unwrap_err().first, "hello");
    assert_eq!(started.elapsed().as_secs(), PATIENCE.as_secs());
}

#[test]
fn a_server_keeps_so_many_waiting_and_those_that_left_do_not_count() {
    let server = Server::with_room_for(1);
    let mut waiting: Vec<_> = (0..MOST_WAITING).map(|_| server.wait().unwrap()).collect();

    assert_eq!(server.wait().unwrap_err(), Refusal::Full);
    waiting.pop();
    assert!(server.wait().is_ok());
}

#[test]
fn a_server_is_found_for_as_long_as_it_is_here() {
    let roll = Roll::new(1);
    let server = roll.enter(name(1));

    assert!(Arc::ptr_eq(&server, &roll.enter(name(1))));
    assert!(Arc::ptr_eq(&server, &roll.find(&name(1)).unwrap()));
    assert!(roll.find(&name(2)).is_none());

    roll.forget_the_gone();
    assert_eq!(held(&roll.servers).len(), 1);
    drop(server);
    assert!(roll.find(&name(1)).is_none());
    roll.forget_the_gone();
    assert!(held(&roll.servers).is_empty());
}

#[tokio::test]
async fn a_server_has_so_many_visitors_and_one_that_is_handed_on_keeps_their_room() {
    let server = Server::with_room_for(1);
    let first = server.wait().unwrap();
    server.hand(visitor().await).await.unwrap();
    let here = first.await.unwrap();
    let _second = server.wait().unwrap();

    let refused = server.hand(visitor().await).await;
    let handed_on = server.hand(here).await;

    assert!(refused.is_err());
    assert!(handed_on.is_ok());
}
