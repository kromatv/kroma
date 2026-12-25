#![cfg(unix)]

use std::sync::atomic::Ordering;

use kroma_module_host::{NetworkAction, NetworkRoute};
use kroma_testing::TlsDevice;

mod component_support;

use component_support::wasm::guest_component;
use component_support::{DECLARES, GUEST, RAW_UDP, Server, http_answering, http_server, udp_echo};

const NOTHING: &str = r#", "storage": {}"#;

#[test]
fn a_call_a_component_makes_goes_through_its_gateway_and_is_journaled() {
    let server = Server::new("component-fetch", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let (port, hits) = http_server("from the target");

    let answered = server.get(&endpoint, &format!("/fetch?http://127.0.0.1:{port}/"));

    assert_eq!(answered.text(), "200 from the target");
    assert_eq!(hits.load(Ordering::SeqCst), 1);
    let flows = server.network.flows.lock().unwrap();
    assert_eq!(flows[0].purpose, "probe");
    assert_eq!(flows[0].route, NetworkRoute::Direct);
    let told: Vec<_> = flows.iter().filter(|flow| flow.carried).collect();
    assert_eq!(told.len(), 1);
    assert_eq!((told[0].status, told[0].port), (Some(200), port));
}

#[test]
fn a_call_sent_elsewhere_follows_there() {
    let server = Server::new("component-redirect", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let (port, _) = http_server("from the target");
    let elsewhere = format!("location: http://127.0.0.1:{port}/\r\ncontent-length: 0\r\n\r\n");
    let (first, _) = http_answering("302 Found", &elsewhere);

    let answered = server.get(&endpoint, &format!("/fetch?http://127.0.0.1:{first}/"));

    assert_eq!(answered.text(), "200 from the target");
}

#[test]
fn a_component_reads_a_devices_key_then_reaches_it_pinned_to_that_key() {
    let server = Server::new("component-peer-key", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let device = TlsDevice::serving(2);

    let read = server.get(&endpoint, &format!("/peer-key?{}", device.url));
    let pinned = format!("/pinned?key={}&url={}", read.text().replace('+', "%2B"), device.url);
    let reached = server.get(&endpoint, &pinned);

    assert_eq!(read.text(), device.key);
    assert_eq!(reached.text(), "200 ok");
    assert!(server.network.flows.lock().unwrap().iter().all(|flow| flow.purpose == "probe"));
    assert!(device.requests()[1].starts_with(b"GET /api HTTP/1.1"));
}

#[test]
fn a_component_pinned_to_another_key_never_sends_its_request() {
    let server = Server::new("component-pinned-other", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let device = TlsDevice::serving(1);
    let other = "sha256//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

    let answered = server.get(&endpoint, &format!("/pinned?key={other}&url={}", device.url));

    assert!(answered.text().starts_with("refused"), "{}", answered.text());
    assert_eq!(device.requests(), vec![Vec::<u8>::new()]);
}

#[test]
fn a_key_the_policy_refuses_to_read_is_never_asked_for() {
    let server = Server::new("component-peer-key-refused", NetworkAction::Block);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let (port, hits) = http_server("from the target");

    let answered = server.get(&endpoint, &format!("/peer-key?https://127.0.0.1:{port}/"));

    assert!(answered.text().contains("not for you"), "{}", answered.text());
    assert_eq!(hits.load(Ordering::SeqCst), 0);
}

#[test]
fn a_call_the_policy_refuses_reaches_nothing_and_says_why() {
    let server = Server::new("component-refused", NetworkAction::Block);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let (port, hits) = http_server("from the target");

    let answered = server.get(&endpoint, &format!("/fetch?http://127.0.0.1:{port}/"));

    assert!(
        answered.text().contains("not for you"),
        "{}",
        answered.text()
    );
    assert_eq!(hits.load(Ordering::SeqCst), 0);
    assert_eq!(
        server.network.flows.lock().unwrap()[0].route,
        NetworkRoute::Blocked
    );
}

#[test]
fn a_component_that_declares_nothing_has_no_network() {
    let server = Server::new("component-undeclared", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), NOTHING);
    let (port, hits) = http_server("from the target");

    let answered = server.get(&endpoint, &format!("/fetch?http://127.0.0.1:{port}/"));

    assert!(
        answered.text().contains("no network"),
        "{}",
        answered.text()
    );
    assert_eq!(hits.load(Ordering::SeqCst), 0);
}

#[test]
fn a_header_name_that_names_a_file_is_refused_and_journaled() {
    let server = Server::new("component-header-file", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let (port, hits) = http_server("from the target");

    let answered = server.get(
        &endpoint,
        &format!("/fetch-header?http://127.0.0.1:{port}/"),
    );

    assert!(
        answered.text().contains("is not an HTTP field name"),
        "{}",
        answered.text()
    );
    assert_eq!(hits.load(Ordering::SeqCst), 0);
    assert_eq!(
        server.network.flows.lock().unwrap()[0].route,
        NetworkRoute::Blocked
    );
}

#[test]
fn a_download_lands_in_the_folder_the_module_holds() {
    let server = Server::new("component-download", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let (port, _hits) = http_server("from the target");

    let answered = server.get(
        &endpoint,
        &format!("/download/landed?http://127.0.0.1:{port}/"),
    );

    assert_eq!(answered.text(), "200");
    assert_eq!(
        std::fs::read_to_string(server.own_dir(GUEST).join("landed")).unwrap(),
        "from the target"
    );
}

#[test]
fn a_download_to_a_link_a_module_planted_lands_nowhere_else() {
    let server = Server::new("component-download-link", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let (port, _hits) = http_server("from the target");
    let planted = server.get(&endpoint, "/plant/landing?../escaped").text();

    let answered = server.get(
        &endpoint,
        &format!("/download/landing?http://127.0.0.1:{port}/"),
    );

    assert_eq!(planted, "Some(Ok(()))");
    assert!(answered.text().starts_with("refused"), "{}", answered.text());
    assert!(!server.data_dir.join("modules/escaped").exists());
}

#[test]
fn a_component_that_declares_udp_exchanges_a_datagram_filed_under_its_purpose() {
    let server = Server::new("component-udp", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), RAW_UDP);
    let peer = udp_echo();

    let answered = server.get(&endpoint, &format!("/udp?{peer}"));

    assert_eq!(answered.text(), format!("pong from {peer}"));
    let flows = server.network.flows.lock().unwrap();
    assert_eq!(
        (flows[0].purpose.as_str(), flows[0].method.as_str(), flows[0].port),
        ("discovery", "UDP", peer.port())
    );
}

#[test]
fn a_component_whose_entries_name_no_protocol_holds_no_socket() {
    let server = Server::new("component-no-socket", NetworkAction::Direct);
    let endpoint = server.started(GUEST, guest_component(), DECLARES);
    let peer = udp_echo();

    let answered = server.get(&endpoint, &format!("/udp?{peer}"));

    assert_eq!(answered.text(), "PermissionDenied");
}
