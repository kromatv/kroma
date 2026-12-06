use std::sync::mpsc;
use std::time::Duration;

use axum::http::StatusCode;
use axum::response::IntoResponse;
use axum::routing::get;
use axum::{Json, Router};
use kroma_module_host::HostCtx;
use kroma_module_wire::{LanFailure, PinnedAnswer, PinnedRequest};
use serde_json::{Value, json};

use crate::RemoteHost;

const SALON: &str = "tv-salon-01";

fn bridge(path: &str) -> PinnedRequest {
    PinnedRequest {
        url: format!("https://192.168.1.20{path}"),
        method: "GET".into(),
        body: None,
        key: None,
    }
}

async fn ask(Json(asked): Json<Value>) -> impl IntoResponse {
    match asked["request"]["url"].as_str() {
        Some(url) if url.ends_with("/lights") && asked["television"] == SALON => {
            Json(json!({ "status": 200, "body": "{}", "key": "sha256//k" })).into_response()
        }
        Some(url) if url.ends_with("/moved") => (
            StatusCode::BAD_GATEWAY,
            Json(json!({ "failure": "otherKey" })),
        )
            .into_response(),
        _ => (StatusCode::INTERNAL_SERVER_ERROR, "no").into_response(),
    }
}

fn start_core(socket: &std::path::Path) {
    let listed = || async { Json(json!({ "televisions": [SALON] })) };
    super::serve(
        Router::new().route("/api/_host/lan", get(listed).post(ask)),
        socket,
    );
}

type Heard = (Vec<String>, [Result<PinnedAnswer, LanFailure>; 3]);

#[test]
fn a_module_has_a_television_make_a_request_on_its_network() {
    let dir = super::scratch("host-lan");
    let core = dir.path().join("core.sock");
    start_core(&core);
    let (tx, rx) = mpsc::channel::<Heard>();

    let wire = move |host: &RemoteHost| {
        let answers = [
            host.lan_request(SALON, &bridge("/lights")),
            host.lan_request(SALON, &bridge("/moved")),
            host.lan_request(SALON, &bridge("/broken")),
        ];
        tx.send((host.lan_televisions(), answers))
            .expect("the calls answered");
        Router::new()
    };
    super::on_a_socket(
        super::env(dir.path(), "tv.kroma.lan-test", &core),
        &dir.path().join("module.sock"),
        wire,
        vec![],
    );

    let (televisions, [answered, moved, broken]) = rx
        .recv_timeout(Duration::from_secs(30))
        .expect("the module reached the core");

    assert_eq!(televisions, vec![SALON.to_string()]);
    assert_eq!(answered.map(|answer| answer.status), Ok(200));
    assert_eq!(moved, Err(LanFailure::OtherKey));
    assert_eq!(broken, Err(LanFailure::Unreachable));
}
