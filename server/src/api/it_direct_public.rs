use std::net::{IpAddr, Ipv4Addr, SocketAddr};

use axum::http::StatusCode;
use axum::{Extension, Router};
use serde_json::json;

use crate::api::direct::OverHttps;
use crate::api::test_support::{TestApp, get, get_from, offer, proof_of, send, test_app};
use crate::services::direct::PublicRoute;

const STRANGER: SocketAddr = SocketAddr::new(IpAddr::V4(Ipv4Addr::new(9, 9, 9, 9)), 51000);
const UNTIL_MS: i64 = 1_800_000_000_000;

fn open_to_the_internet() -> TestApp {
    let t = test_app();
    t.state.direct.set_public_route(PublicRoute::Open {
        ip: "81.2.69.160".parse().unwrap(),
        until_ms: UNTIL_MS,
    });
    t
}

fn over_https(t: &TestApp) -> Router {
    t.app.clone().layer(Extension(OverHttps))
}

#[tokio::test]
async fn the_public_address_is_offered_once_its_certificate_is_signed() {
    let t = open_to_the_internet();

    let body = offer(&t).await;

    let routes = body["routes"].as_array().expect("routes");
    assert_eq!(routes.last(), Some(&json!("https://81.2.69.160")));
}

#[tokio::test]
async fn the_public_address_is_offered_with_the_routes_at_home_off() {
    let t = open_to_the_internet();
    let off = json!({ "directConnections": false });

    send(
        &t.app,
        "PUT",
        "/api/admin/settings",
        Some(&t.token),
        Some(off),
    )
    .await;
    let body = offer(&t).await;

    assert_eq!(body["routes"], json!(["https://81.2.69.160"]));
}

#[tokio::test]
async fn a_caller_from_the_internet_is_answered_over_https_while_the_route_is_open() {
    let t = open_to_the_internet();
    let offer = offer(&t).await;
    let uri = proof_of(&offer);

    let (in_the_clear, _, _) = get_from(&t.app, STRANGER, &uri, None, &[]).await;
    let (encrypted, _, answer) = get_from(&over_https(&t), STRANGER, &uri, None, &[]).await;

    assert_eq!(in_the_clear, StatusCode::NOT_FOUND);
    assert_eq!(encrypted, StatusCode::OK);
    assert_eq!(answer["answer"], offer["answer"]);
}

#[tokio::test]
async fn a_caller_from_the_internet_is_told_nothing_through_a_proxy_nobody_named() {
    let t = open_to_the_internet();
    let uri = proof_of(&offer(&t).await);

    let (status, _, _) = get_from(
        &over_https(&t),
        STRANGER,
        &uri,
        None,
        &[("cf-connecting-ip", "203.0.113.7"), ("cf-ray", "8f2b-ZRH")],
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_caller_from_the_internet_is_told_nothing_while_no_route_is_open() {
    let t = test_app();
    let uri = proof_of(&offer(&t).await);

    for route in [PublicRoute::Closed, PublicRoute::Asking] {
        t.state.direct.set_public_route(route.clone());
        let (status, _, _) = get_from(&over_https(&t), STRANGER, &uri, None, &[]).await;
        assert_eq!(status, StatusCode::NOT_FOUND, "{route:?}");
    }
}

#[tokio::test]
async fn an_admin_reads_where_the_route_stands() {
    let t = open_to_the_internet();
    let uri = "/api/admin/network/public-route";

    let (_, open) = get(&t.app, uri, Some(&t.token)).await;
    t.state.direct.set_public_route(PublicRoute::Refused {
        why: "nothing answered on port 443".into(),
        retry_ms: UNTIL_MS,
    });
    let (_, refused) = get(&t.app, uri, Some(&t.token)).await;
    t.state.direct.set_public_route(PublicRoute::Closed);
    let (_, closed) = get(&t.app, uri, Some(&t.token)).await;

    assert_eq!(
        open,
        json!({ "state": "open", "ip": "81.2.69.160", "untilMs": UNTIL_MS })
    );
    assert_eq!(
        refused,
        json!({
            "state": "refused",
            "why": "nothing answered on port 443",
            "retryMs": UNTIL_MS
        })
    );
    assert_eq!(closed, json!({ "state": "closed" }));
}
