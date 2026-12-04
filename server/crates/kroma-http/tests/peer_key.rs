use std::net::TcpListener;

use kroma_http::{Fetch, PeerKey};
use kroma_testing::TlsDevice;

fn key_of(device: &TlsDevice) -> PeerKey {
    device.key.parse().unwrap()
}

fn another_key() -> PeerKey {
    "sha256//v9+tjcU0ZK9Vo8ZREisaGP9SwbxljqP6PDDJ8Ss5ZtM="
        .parse()
        .unwrap()
}

#[test]
fn the_key_a_device_shows_is_read_without_sending_it_anything() {
    let device = TlsDevice::serving(1);

    let shown = Fetch::new().peer_key(&device.url).unwrap();

    assert_eq!(shown, key_of(&device));
    assert_eq!(device.requests(), vec![Vec::<u8>::new()]);
}

#[test]
fn a_call_pinned_to_the_key_the_device_shows_reaches_it() {
    let device = TlsDevice::serving(1);

    let response = Fetch::new()
        .pin_key(key_of(&device))
        .get(&device.url)
        .unwrap();

    assert_eq!(
        (response.status, response.body.as_slice()),
        (200, b"ok".as_slice())
    );
    assert!(device.requests()[0].starts_with(b"GET /api HTTP/1.1"));
}

#[test]
fn a_call_pinned_to_another_key_never_sends_its_request() {
    let device = TlsDevice::serving(1);

    let refused = Fetch::new()
        .pin_key(another_key())
        .header("authorization", "Bearer secret")
        .get(&device.url);

    assert!(refused.is_err());
    assert_eq!(device.requests(), vec![Vec::<u8>::new()]);
}

#[test]
fn a_call_with_no_pin_still_refuses_a_certificate_nobody_signed() {
    let device = TlsDevice::serving(1);

    let refused = Fetch::new().get(&device.url);

    assert!(refused.is_err());
    assert_eq!(device.requests(), vec![Vec::<u8>::new()]);
}

#[test]
fn a_server_that_cannot_be_reached_shows_no_key() {
    let closed = TcpListener::bind("127.0.0.1:0").unwrap();
    let url = format!("https://{}/", closed.local_addr().unwrap());
    drop(closed);

    let error = Fetch::new()
        .max_time(5)
        .peer_key(&url)
        .unwrap_err()
        .to_string();

    assert!(error.contains("showed no certificate key"), "{error}");
}
