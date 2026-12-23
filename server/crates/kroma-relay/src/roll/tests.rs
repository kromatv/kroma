#![allow(
    clippy::disallowed_methods,
    reason = "connects to a listener of its own"
)]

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

#[tokio::test]
async fn a_visitor_goes_to_the_connection_that_came_last_and_is_still_there() {
    let server = Server::with_room_for(1, 1);
    let mut first = server.wait().unwrap();
    let mut second = server.wait().unwrap();
    drop(server.wait().unwrap());

    server.hand(visitor().await).await.unwrap();

    assert!(second.try_recv().is_ok());
    assert!(first.try_recv().is_err());
}

#[tokio::test]
async fn a_visitor_waits_for_the_next_connection() {
    let server = Arc::new(Server::with_room_for(1, 1));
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

    let back = Server::with_room_for(1, 1).hand(visitor).await;

    assert_eq!(back.unwrap_err().first, "hello");
    assert_eq!(started.elapsed().as_secs(), PATIENCE.as_secs());
}

#[test]
fn a_server_keeps_so_many_waiting_and_those_that_left_do_not_count() {
    let server = Server::with_room_for(1, 1);
    let mut waiting: Vec<_> = (0..MOST_WAITING).map(|_| server.wait().unwrap()).collect();

    assert_eq!(server.wait().unwrap_err(), Refusal::Full);
    waiting.pop();
    assert!(server.wait().is_ok());
}

const OWN: &str = "one.example.net";
const CHOSEN: &str = "max.example.net";

fn entered(roll: &Roll, own: &str, since: u64) -> Arc<Server> {
    roll.enter(own.to_owned(), (&[CHOSEN.to_owned()], since))
}

#[test]
fn a_server_is_found_by_each_of_its_names_for_as_long_as_it_is_here() {
    let roll = Roll::new(1, 1);
    let server = entered(&roll, OWN, 5);

    for host in [OWN, CHOSEN] {
        assert!(Arc::ptr_eq(&server, &roll.find(host).unwrap()));
    }
    assert!(Arc::ptr_eq(&server, &entered(&roll, OWN, 6)));
    assert!(roll.find("two.example.net").is_none());

    roll.forget_the_gone();
    assert_eq!(held(&roll.servers).len(), 2);
    drop(server);
    assert!(roll.find(OWN).is_none());
    roll.forget_the_gone();
    assert!(held(&roll.servers).is_empty());
}

#[test]
fn a_name_goes_with_the_newest_pass_that_gives_it() {
    let roll = Roll::new(1, 1);
    let last = entered(&roll, OWN, 5);

    let next = entered(&roll, "two.example.net", 6);
    entered(&roll, OWN, 5);

    assert!(Arc::ptr_eq(&next, &roll.find(CHOSEN).unwrap()));
    assert!(Arc::ptr_eq(&last, &roll.find(OWN).unwrap()));
    drop(next);
    entered(&roll, OWN, 5);
    assert!(Arc::ptr_eq(&last, &roll.find(CHOSEN).unwrap()));
}

#[test]
fn a_name_two_passes_of_one_moment_give_goes_with_the_last_to_come() {
    let roll = Roll::new(1, 1);
    let _first = entered(&roll, OWN, 5);

    let last = entered(&roll, "two.example.net", 5);

    assert!(Arc::ptr_eq(&last, &roll.find(CHOSEN).unwrap()));
}

#[tokio::test]
async fn a_server_that_is_on_its_way_is_awaited_by_name() {
    let roll = Arc::new(Roll::new(1, 1));
    let looking = tokio::spawn({
        let roll = roll.clone();
        async move { roll.awaited(CHOSEN).await.is_some() }
    });
    tokio::task::yield_now().await;

    let _elsewhere = roll.enter("two.example.net".to_owned(), (&[], 5));
    let _server = entered(&roll, OWN, 5);

    assert!(looking.await.unwrap());
}

#[tokio::test]
async fn a_server_has_so_many_visitors_and_one_that_is_handed_on_keeps_their_room() {
    let server = Server::with_room_for(1, 1);
    let first = server.wait().unwrap();
    server.hand(visitor().await).await.unwrap();
    let here = first.await.unwrap();
    let _second = server.wait().unwrap();

    let refused = server.hand(visitor().await).await;
    let handed_on = server.hand(here).await;

    assert!(refused.is_err());
    assert!(handed_on.is_ok());
}
