//! Integration tests for a request a television makes on its own network for a
//! module: the television says hello on `GET /api/events`, a module that
//! declares `net.throughTelevision` lists it at `/_host/lan` and has it make a
//! request, which goes down that one socket, and the answer comes back up it.

use std::time::Duration;

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{EventSocket, TestApp, installed_module, send, serve, test_app};
use crate::db;
use crate::infra::events::ServerEvent;

const LIGHTS: &str = "com.example.lights";
const DECLARED: &str = r#", "permissions": { "net": { "throughTelevision": true } }"#;
const KEY: &str = "sha256//AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA=";

fn bridge() -> Value {
    json!({
        "url": "https://192.168.1.20/clip/v2/resource/light",
        "method": "PUT",
        "headers": { "hue-application-key": "app-key-1" },
        "body": "{\"on\":true}",
        "key": KEY
    })
}

fn device(t: &TestApp) -> String {
    db::session_device_id(&t.state.db, &t.token)
        .expect("read the session's device")
        .expect("a session minted from an access token")
}

async fn listening(t: &TestApp) -> EventSocket {
    let mut socket = EventSocket::open(serve(t).await, &t.token).await;
    socket.say_json(&json!({ "type": "lan.hello" })).await;
    for _ in 0..200 {
        if !t.state.sockets.lan.televisions().is_empty() {
            return socket;
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
    panic!("the television never listened");
}

fn ask(t: &TestApp, token: &str, request: Value) -> tokio::task::JoinHandle<(StatusCode, Value)> {
    let (seam, token) = (t.seam.clone(), token.to_string());
    let body = json!({ "television": device(t), "request": request });
    tokio::spawn(
        async move { send(&seam, "POST", "/api/_host/lan", Some(&token), Some(body)).await },
    )
}

#[tokio::test]
async fn a_declaring_module_lists_the_television_that_said_hello() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);
    let _socket = listening(&t).await;

    let (status, body) = t.module(&token).get("/api/_host/lan").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "televisions": [device(&t)] }));
}

#[tokio::test]
async fn a_declaring_module_lists_one_accounts_televisions_and_no_other() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);
    let _socket = listening(&t).await;
    let own = format!("/api/_host/lan?account={}", t.user_id);

    let (status, body) = t.module(&token).get(&own).await;
    let (_, other) = t
        .module(&token)
        .get("/api/_host/lan?account=someone-else")
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        body,
        json!({ "account": t.user_id, "televisions": [device(&t)] })
    );
    assert_eq!(
        other,
        json!({ "account": "someone-else", "televisions": [] })
    );
}

#[tokio::test]
async fn the_request_goes_down_the_televisions_socket_and_its_answer_comes_back() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);
    let mut socket = listening(&t).await;

    let call = ask(&t, &token, bridge());
    let request = socket.next_of("lan.request").await;
    let answer = json!({ "status": 200, "body": "[]", "key": KEY });
    let mut reply = json!({ "type": "lan.answer", "requestId": request["requestId"] });
    reply
        .as_object_mut()
        .unwrap()
        .extend(answer.as_object().unwrap().clone());
    socket.say_json(&reply).await;
    let (status, body) = call.await.expect("the call");

    assert_eq!(request["module"], LIGHTS);
    assert_eq!(request["url"], bridge()["url"]);
    assert_eq!(request["method"], "PUT");
    assert_eq!(request["headers"], bridge()["headers"]);
    assert_eq!(request["key"], KEY);
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, answer);
}

#[tokio::test]
async fn a_failure_the_television_reports_reaches_the_module() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);
    let mut socket = listening(&t).await;

    let call = ask(&t, &token, bridge());
    let request = socket.next_of("lan.request").await;
    let reply =
        json!({ "type": "lan.answer", "requestId": request["requestId"], "failure": "otherKey" });
    socket.say_json(&reply).await;
    let (status, body) = call.await.expect("the call");

    assert_eq!(status, StatusCode::BAD_GATEWAY);
    assert_eq!(body, json!({ "failure": "otherKey" }));
}

#[tokio::test]
async fn another_socket_of_the_same_account_does_not_hear_the_request() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);
    let mut socket = listening(&t).await;
    let mut other = EventSocket::open(serve(&t).await, &t.token).await;

    let call = ask(&t, &token, bridge());
    socket.next_of("lan.request").await;
    t.state.events.publish(ServerEvent::LibraryUpdated);
    let mut heard = Vec::new();
    loop {
        let frame = other.next().await;
        if frame["type"] == "library.updated" {
            break;
        }
        heard.push(frame["type"].clone());
    }
    call.abort();

    assert!(!heard.contains(&json!("lan.request")), "{heard:?}");
}

#[tokio::test]
async fn a_module_that_does_not_declare_it_is_refused() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, "");
    let _socket = listening(&t).await;

    let (listed, listing) = t.module(&token).get("/api/_host/lan").await;
    let (asked, answer) = ask(&t, &token, bridge()).await.expect("the call");

    assert_eq!(listed, StatusCode::FORBIDDEN);
    assert_eq!(asked, StatusCode::FORBIDDEN);
    assert_eq!(listing, json!({ "failure": "undeclared" }));
    assert_eq!(answer, json!({ "failure": "undeclared" }));
}

#[tokio::test]
async fn a_request_to_a_public_address_is_refused_before_it_is_sent() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);
    let _socket = listening(&t).await;
    let public = json!({ "url": "https://8.8.8.8/", "method": "GET" });

    let (status, body) = ask(&t, &token, public).await.expect("the call");

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body, json!({ "failure": "refused" }));
}

#[tokio::test]
async fn a_television_that_did_not_say_hello_is_absent() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);

    let (status, body) = ask(&t, &token, bridge()).await.expect("the call");

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body, json!({ "failure": "absent" }));
}

#[tokio::test]
async fn a_caller_that_is_no_module_lists_no_television() {
    let t = test_app();

    let (status, _) = t.module("not-a-module").get("/api/_host/lan").await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_television_that_never_answers_is_silent_and_busy_while_two_wait_on_it() {
    let t = test_app();
    let token = installed_module(&t, LIGHTS, DECLARED);
    let mut socket = listening(&t).await;
    let waiting = [ask(&t, &token, bridge()), ask(&t, &token, bridge())];
    socket.next_of("lan.request").await;
    socket.next_of("lan.request").await;

    let (busy, _) = ask(&t, &token, bridge()).await.expect("the call");
    tokio::time::pause();
    let mut silent = Vec::new();
    for call in waiting {
        silent.push(call.await.expect("the call").0);
    }

    assert_eq!(busy, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(silent, [StatusCode::GATEWAY_TIMEOUT; 2]);
}
