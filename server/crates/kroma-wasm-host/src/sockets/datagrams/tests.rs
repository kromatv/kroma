use std::net::{IpAddr, Ipv4Addr};
use std::time::Duration;

use super::*;
use crate::{SocketCall, SocketGrant, Sockets};

const NOBODY: (Ipv4Addr, u16) = (Ipv4Addr::LOCALHOST, 1);

struct Everyone;

impl Sockets for Everyone {
    fn allows(&self, _call: &SocketCall<'_>) -> bool {
        true
    }

    fn resolve(&self, _name: &str) -> Option<Vec<IpAddr>> {
        None
    }
}

fn held() -> Arc<Held> {
    Held::new(SocketGrant {
        tcp: false,
        udp: true,
        rules: Arc::new(Everyone),
    })
}

fn ping(address: (Ipv4Addr, u16)) -> OutgoingDatagram {
    OutgoingDatagram {
        data: b"ping".to_vec(),
        remote_address: Some(SocketAddr::from(address).into()),
    }
}

async fn socket() -> Arc<UdpSocket> {
    let socket = UdpSocket::bind((Ipv4Addr::LOCALHOST, 0)).await.unwrap();
    socket.writable().await.unwrap();
    Arc::new(socket)
}

async fn first_error(incoming: &Incoming) -> ErrorCode {
    loop {
        match incoming.receive(1) {
            Ok(_) => incoming.socket.readable().await.unwrap(),
            Err(error) => return error.downcast().unwrap(),
        }
    }
}

#[expect(
    clippy::disallowed_methods,
    reason = "the test's own socket, on loopback"
)]
#[tokio::test]
async fn a_port_nobody_holds_is_an_error_to_whoever_waits_for_its_answer() {
    let socket = socket().await;
    let incoming = Incoming::new(Arc::clone(&socket), None, held());
    let own = socket.local_addr().unwrap();
    socket.send_to(b"to itself", own).await.unwrap();
    socket.readable().await.unwrap();
    socket.connect(NOBODY).await.unwrap();
    socket.send(b"ping").await.unwrap();

    let refused = tokio::time::timeout(Duration::from_secs(10), first_error(&incoming)).await;

    assert!(matches!(
        refused.unwrap(),
        ErrorCode::ConnectionRefused | ErrorCode::ConnectionReset
    ));
}

#[expect(
    clippy::disallowed_methods,
    reason = "the test's own socket, on loopback"
)]
#[tokio::test]
async fn a_call_takes_what_has_arrived_and_waits_for_no_more() {
    let socket = socket().await;
    let incoming = Incoming::new(Arc::clone(&socket), None, held());
    let own = socket.local_addr().unwrap();
    socket.send_to(b"to itself", own).await.unwrap();
    socket.readable().await.unwrap();

    let received = incoming.receive(2).unwrap();

    assert_eq!(received.len(), 1);
    assert_eq!(received[0].data, b"to itself");
}

#[tokio::test]
async fn a_datagram_the_system_refuses_to_send_is_an_error() {
    let outgoing = Outgoing::new(socket().await, None, held());

    let to_everyone = outgoing.send_one(&ping((Ipv4Addr::BROADCAST, 9)));

    assert_eq!(
        to_everyone.unwrap_err().downcast().unwrap(),
        ErrorCode::AccessDenied
    );
}

#[tokio::test]
async fn a_batch_sends_up_to_its_first_bad_datagram_and_no_more_than_was_permitted() {
    let held = held();
    let mut outgoing = Outgoing::new(socket().await, None, Arc::clone(&held));
    let batch = [ping(NOBODY), ping((Ipv4Addr::LOCALHOST, 0))];
    let mut heavy = ping(NOBODY);
    heavy.data.resize(LARGEST_DATAGRAM, 0);

    let unasked = outgoing.send(&batch);
    outgoing.check_send().unwrap();
    let sent = outgoing.send(&batch);
    outgoing.check_send().unwrap();
    while held.spend(LARGEST_DATAGRAM) {}
    let over_budget = outgoing.send(&[heavy]);

    assert!(unasked.unwrap_err().downcast().is_err());
    assert_eq!((sent.unwrap(), over_budget.unwrap()), (1, 0));
}
