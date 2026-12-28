use tokio::io::AsyncWriteExt;

use super::*;
use crate::test_support::{pass, relay, two_ends, visitor};

fn line(relay: &Relay, server: &Arc<Server>) -> Line {
    let pass = pass(now());
    Line {
        licence: relay.licences.of(&pass),
        visitor: server.wait().unwrap(),
        server: server.clone(),
        pass,
    }
}

#[tokio::test]
async fn a_visitor_who_comes_as_their_connection_ends_goes_to_another() {
    let relay = relay();
    relay.leaving.cancel();
    let server = relay.roll.enter("home".into(), (&[], 0));
    let (stream, _far) = two_ends().await;
    let mut passed_on = 0;

    for _ in 0..64 {
        let mut other = server.wait().unwrap();
        let mut line = line(&relay, &server);
        server.hand(visitor().await).await.unwrap();

        let here = relay.visitor_for(&mut line, &stream).await.is_some();
        let there = other.try_recv().is_ok();

        assert_ne!(here, there);
        passed_on += usize::from(there);
    }

    assert!(passed_on > 0);
}

#[tokio::test]
async fn a_visitor_their_server_cannot_be_told_of_goes_to_its_next_connection() {
    let relay = relay();
    let server = relay.roll.enter("home".into(), (&[], 0));
    let line = line(&relay, &server);
    let mut next = server.wait().unwrap();
    let (mut stream, mut far) = two_ends().await;
    let hello = [&b"KROMA/T1"[..], &[7; 32], &[0, 1], b"p"].concat();
    far.write_all(&hello).await.unwrap();
    let knock = Knock::read(&mut stream, (&relay.name, &relay.key)).await;
    stream.shutdown().await.unwrap();

    let left = relay.join((knock.unwrap(), line), stream, visitor().await).await;

    assert!(left.is_ok());
    assert!(next.try_recv().is_ok());
}
