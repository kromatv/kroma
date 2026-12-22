use std::sync::mpsc;
use std::time::Duration;

use axum::http::StatusCode;
use axum::routing::{get, post};
use axum::{Json, Router};
use kroma_module_host::HostCtx;
use serde_json::{Value, json};

use crate::RemoteHost;

type Told = (Option<String>, Option<String>);

async fn sign(Json(ask): Json<Value>) -> Json<Value> {
    let signature = format!("signed {}", ask["payload"].as_str().unwrap());
    Json(json!({ "key": "abc", "signature": signature }))
}

fn told_by(core: Router) -> Told {
    let dir = super::scratch("host-identity");
    let socket = dir.path().join("core.sock");
    super::serve(core, &socket);
    let (tx, rx) = mpsc::channel::<Told>();
    let wire = move |host: &RemoteHost| {
        tx.send((host.server_key(), host.sign_for_plus("{}")))
            .expect("the calls answered");
        Router::new()
    };
    super::on_a_socket(
        super::env(dir.path(), "tv.kroma.identity-test", &socket),
        &dir.path().join("module.sock"),
        wire,
        vec![],
    );
    rx.recv_timeout(Duration::from_secs(30))
        .expect("the module reached the core")
}

#[test]
fn a_module_learns_the_servers_key_and_has_a_request_signed() {
    let core = Router::new()
        .route(
            "/api/_host/identity",
            get(async || Json(json!({ "key": "abc" }))),
        )
        .route("/api/_host/identity/sign", post(sign));

    let (key, signature) = told_by(core);

    assert_eq!(key.as_deref(), Some("abc"));
    assert_eq!(signature.as_deref(), Some("signed {}"));
}

#[test]
fn a_module_the_core_refuses_and_one_on_an_older_core_are_told_nothing() {
    let refusal = async || (StatusCode::FORBIDDEN, Json(json!({ "key": "abc" })));
    let refusing = Router::new().route("/api/_host/identity", get(refusal));

    assert_eq!(told_by(refusing), (None, None));
    assert_eq!(told_by(Router::new()), (None, None));
}
