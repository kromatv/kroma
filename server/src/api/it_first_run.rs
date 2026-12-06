//! Integration tests for first run (`src/api/accounts/credentials.rs`): the one
//! account an empty server grants the whole machine to, and the invite every
//! account after it needs.

use std::sync::Arc;

use axum::http::StatusCode;
use axum::Router;
use serde_json::json;
use tokio::sync::Barrier;

use crate::api::test_support::{raw, raw_from, send, test_app, TestApp, PASSWORD};
use crate::model::Permission;

// A fresh server: no accounts at all. `test_app` seeds an owner, so the very
// first-registration path is otherwise unreachable.
fn empty_of_accounts(t: &TestApp) {
    t.state
        .db
        .get()
        .unwrap()
        .execute("DELETE FROM users", [])
        .unwrap();
}

async fn register(app: &Router, email: &str, username: &str) -> (StatusCode, serde_json::Value) {
    send(
        app,
        "POST",
        "/api/auth/register",
        None,
        Some(json!({ "email": email, "username": username, "password": PASSWORD })),
    )
    .await
}

#[tokio::test]
async fn the_first_account_on_a_fresh_server_is_the_owner() {
    // Nobody can mint an invite before the first account exists, so if this
    // path required one a fresh install would be permanently unusable - and if
    // it granted the default permissions instead, the owner could not reach the
    // admin console to grant themselves any.
    let t = test_app();
    empty_of_accounts(&t);

    let (status, body) = register(&t.app, "first@test.dev", "first").await;

    assert_eq!(status, StatusCode::OK);
    assert!(body["token"].is_string(), "registration opens a session");
    let perms = body["user"]["permissions"].as_array().expect("permissions");
    assert_eq!(
        perms.len(),
        Permission::all().len(),
        "the bootstrap owner gets every permission: {perms:?}"
    );
}

#[tokio::test]
async fn only_the_very_first_account_skips_the_invite() {
    // The second registration is invite-gated even though the first was not -
    // otherwise the server is open to anyone who finds it.
    let t = test_app();
    empty_of_accounts(&t);

    let (first, _) = register(&t.app, "first@test.dev", "first").await;
    assert_eq!(first, StatusCode::OK);

    let (second, body) = register(&t.app, "second@test.dev", "second").await;
    assert_eq!(second, StatusCode::FORBIDDEN);
    assert!(
        body["error"].as_str().is_some_and(|m| !m.is_empty()),
        "{body}"
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 4)]
async fn two_first_registrations_in_flight_leave_one_owner_and_one_refusal() {
    let t = test_app();
    empty_of_accounts(&t);

    let gate = Arc::new(Barrier::new(2));
    let racers = ["alice", "bob"].map(|name| {
        let app = t.app.clone();
        let gate = Arc::clone(&gate);
        tokio::spawn(async move {
            gate.wait().await;
            register(&app, &format!("{name}@test.dev"), name).await.0
        })
    });
    let mut outcomes = Vec::new();
    for racer in racers {
        outcomes.push(racer.await.expect("a racer finished"));
    }
    outcomes.sort_by_key(StatusCode::as_u16);

    assert_eq!(
        outcomes,
        vec![StatusCode::OK, StatusCode::FORBIDDEN],
        "one claims the server, the other is an ordinary signup with no invite"
    );
    let roster = crate::db::list_users(&t.state.db).expect("the roster");
    assert_eq!(roster.len(), 1, "{roster:?}");
    let owner = crate::db::user_by_id(&t.state.db, &roster[0].id)
        .expect("the owner")
        .expect("the owner");
    assert_eq!(owner.permissions, Permission::all());

    let (third, _) = register(&t.app, "carol@test.dev", "carol").await;
    assert_eq!(third, StatusCode::FORBIDDEN);
}

async fn register_from(
    app: &Router,
    client: &str,
    email: &str,
    username: &str,
) -> (StatusCode, serde_json::Value) {
    let (status, _, body) = raw(
        app,
        "POST",
        "/api/auth/register",
        None,
        Some(json!({ "email": email, "username": username, "password": PASSWORD })),
        &[("x-forwarded-for", client)],
    )
    .await;
    (status, body)
}

#[tokio::test]
async fn a_public_address_cannot_claim_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let (status, _) = register_from(&t.app, "203.0.113.7", "intruder@test.dev", "intruder").await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(crate::db::list_users(&t.state.db).expect("the roster").is_empty());
}

#[tokio::test]
async fn a_private_address_claims_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let (status, _) = register_from(&t.app, "192.168.1.20", "first@test.dev", "first").await;

    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_device_on_the_servers_own_ipv6_link_claims_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let (status, _) = register_from(
        &t.app,
        "fe80::1c2d:3e4f:5a6b:7c8d",
        "first@test.dev",
        "first",
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_public_ipv6_address_cannot_claim_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let (status, _) = register_from(
        &t.app,
        "2001:4860:4860::8888",
        "intruder@test.dev",
        "intruder",
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(crate::db::list_users(&t.state.db).expect("the roster").is_empty());
}

async fn claim_with(t: &TestApp, peer: [u8; 4], headers: &[(&str, &str)]) -> StatusCode {
    let peer = std::net::SocketAddr::new(std::net::IpAddr::from(peer), 50000);
    let owner = json!({ "email": "first@test.dev", "username": "first", "password": PASSWORD });
    raw_from(
        &t.app,
        peer,
        ("POST", "/api/auth/register"),
        Some(owner),
        headers,
    )
    .await
    .0
}

const ON_THE_NETWORK: [u8; 4] = [192, 168, 1, 20];
const ON_THIS_MACHINE: [u8; 4] = [127, 0, 0, 1];

#[tokio::test]
async fn a_caller_behind_a_proxy_nobody_named_cannot_claim_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(&t, [172, 18, 0, 2], &[("x-forwarded-for", "203.0.113.7")]).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(
        crate::db::list_users(&t.state.db)
            .expect("the roster")
            .is_empty()
    );
}

#[tokio::test]
async fn a_page_that_names_nobody_cannot_claim_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(&t, ON_THE_NETWORK, &[("origin", "null")]).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(
        crate::db::list_users(&t.state.db)
            .expect("the roster")
            .is_empty()
    );
}

#[tokio::test]
async fn a_page_on_the_web_cannot_claim_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(&t, ON_THE_NETWORK, &[("origin", "https://evil.example")]).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_page_that_pointed_its_own_name_at_the_server_cannot_claim_it() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(
        &t,
        ON_THE_NETWORK,
        &[
            ("host", "evil.example:4040"),
            ("origin", "http://evil.example:4040"),
        ],
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_caller_sent_through_a_public_name_cannot_claim_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(&t, ON_THIS_MACHINE, &[("host", "kroma.example.com")]).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn the_servers_own_page_at_its_address_claims_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(
        &t,
        ON_THE_NETWORK,
        &[
            ("host", "192.168.1.50:4040"),
            ("origin", "http://192.168.1.50:4040"),
        ],
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_servers_own_page_at_a_local_name_claims_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(
        &t,
        ON_THE_NETWORK,
        &[
            ("host", "NAS.local:4040"),
            ("origin", "http://nas.local:4040"),
        ],
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_browser_on_the_servers_own_machine_claims_a_fresh_server() {
    let t = test_app();
    empty_of_accounts(&t);

    let status = claim_with(
        &t,
        ON_THIS_MACHINE,
        &[
            ("host", "localhost:4040"),
            ("origin", "http://localhost:4040"),
        ],
    )
    .await;

    assert_eq!(status, StatusCode::OK);
}
