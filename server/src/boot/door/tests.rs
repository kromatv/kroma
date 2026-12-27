use std::net::TcpListener;

use kroma_module_host::HostCtx;
use serde_json::json;

use super::*;
use crate::api::test_support::{store_settings, test_app, test_app_without_https, TestApp};

fn free_port() -> u16 {
    let holding = TcpListener::bind("127.0.0.1:0").unwrap();
    holding.local_addr().unwrap().port()
}

fn wish(t: &TestApp, is_wanted: bool, port: u16) {
    let port = json!(port.to_string());
    store_settings(t, &[(FROM_OUTSIDE_KEY, json!(is_wanted)), ("httpsPort", port)]);
}

fn is_listened_on(port: u16) -> bool {
    TcpListener::bind(("127.0.0.1", port)).is_err()
}

async fn eventually(t: &TestApp, has_door: bool) {
    let change = async {
        while t.state.direct.has_door() != has_door {
            sleep(Duration::from_millis(20)).await;
        }
    };
    tokio::time::timeout(Duration::from_secs(10), change).await.expect("the door to follow");
}

#[tokio::test]
async fn the_listener_comes_and_goes_with_the_setting_and_a_module_sees_it() {
    let t = test_app();
    let port = free_port();
    let _kept = keep(&t.state, Router::new());
    let before = t.state.setting_bool("httpsEnabled", false);

    wish(&t, true, port);
    eventually(&t, true).await;
    let while_open = (is_listened_on(port), t.state.setting_bool("httpsEnabled", false));
    wish(&t, false, port);
    eventually(&t, false).await;

    assert!(!before);
    assert_eq!(while_open, (true, true));
    assert!(!t.state.setting_bool("httpsEnabled", false));
}

#[test]
fn a_server_opens_no_way_in_until_somebody_asks_for_one() {
    let t = test_app();

    let asked = t.state.settings.get_bool(FROM_OUTSIDE_KEY);

    assert!(!asked);
    assert_eq!(wanted(&t.state), None);
}

#[tokio::test]
async fn the_way_in_is_offered_to_nobody_once_the_listener_has_gone() {
    let t = test_app();
    let port = free_port();
    let _kept = keep(&t.state, Router::new());
    wish(&t, true, port);
    eventually(&t, true).await;
    let ip = "81.2.69.160".parse().unwrap();
    t.state.direct.set_public_route(PublicRoute::Open { ip, until_ms: i64::MAX });

    wish(&t, false, port);
    eventually(&t, false).await;

    assert_eq!(t.state.direct.public_route(), PublicRoute::Closed);
}

#[tokio::test]
async fn a_new_port_replaces_the_listener_and_the_same_one_keeps_it() {
    let t = test_app();
    let app = Router::new();
    let (first, second) = (free_port(), free_port());

    let opened = followed(None, Some(first), (&t.state, &app)).await;
    let kept = followed(opened, Some(first), (&t.state, &app)).await;
    let kept_port = kept.as_ref().map(|door| door.port);
    let moved = followed(kept, Some(second), (&t.state, &app)).await;

    assert_eq!(kept_port, Some(first));
    assert_eq!(moved.map(|door| door.port), Some(second));
}

#[tokio::test]
async fn a_port_another_program_holds_is_never_said_to_be_ours() {
    let t = test_app();
    let holding = TcpListener::bind("127.0.0.1:0").unwrap();

    let taken = Some(holding.local_addr().unwrap().port());

    assert!(followed(None, taken, (&t.state, &Router::new())).await.is_none());
}

#[tokio::test]
async fn a_server_that_cannot_keep_a_certificate_opens_no_way_in() {
    let t = test_app();
    std::fs::write(t.state.config.tls_dir(), "a file in the way of the certificates").unwrap();

    let opened = followed(None, Some(free_port()), (&t.state, &Router::new())).await;

    assert!(opened.is_none());
}

#[test]
fn https_refused_by_the_environment_stays_off_whatever_the_page_asks() {
    let (free, refused) = (test_app(), test_app_without_https());
    wish(&free, true, 8443);
    wish(&refused, true, 8443);

    assert_eq!(wanted(&free.state), Some(8443));
    assert_eq!(wanted(&refused.state), None);
}

#[test]
fn a_port_nothing_can_listen_on_becomes_the_usual_one() {
    let t = test_app();
    let asked = |port: u32| {
        store_settings(&t, &[("httpsPort", json!(port.to_string()))]);
        port_for_https(&t.state)
    };

    assert_eq!([0, 1, 65_535, 70_000].map(asked), [4443, 1, 65_535, 4443]);
}
