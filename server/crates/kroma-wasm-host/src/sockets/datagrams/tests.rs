use std::net::{IpAddr, Ipv4Addr};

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

#[expect(
    clippy::disallowed_methods,
    reason = "the test's own socket, on loopback"
)]
#[tokio::test]
async fn what_the_system_refuses_reaches_the_component_from_either_stream() {
    let socket = socket().await;
    let incoming = Incoming::new(Arc::clone(&socket), None, held());
    let outgoing = Outgoing::new(Arc::clone(&socket), None, held());
    let own = socket.local_addr().unwrap();
    socket.send_to(b"to itself", own).await.unwrap();
    socket.readable().await.unwrap();
    socket.connect(NOBODY).await.unwrap();

    socket.send(b"ping").await.unwrap();
    let refused = incoming.receive(1);
    let kept = incoming.receive(2);
    socket.send(b"ping").await.unwrap();
    let sent = outgoing.send_one(&ping(NOBODY));

    assert_eq!(
        refused.unwrap_err().downcast().unwrap(),
        ErrorCode::ConnectionRefused
    );
    assert_eq!(kept.unwrap()[0].data, b"to itself");
    assert_eq!(
        sent.unwrap_err().downcast().unwrap(),
        ErrorCode::ConnectionRefused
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
