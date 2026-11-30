use kroma::testing::{StubHost, TestApp};
use kroma::{Module, Router};
use serde_json::{json, Value};

use super::*;

use crate::test_support::{mint, post, Household, MACHINE};

const PIN: &str = r#"<pin id="4242" code="{{code}}" authToken=""/>"#;

struct Over(Reader);

impl Module for Over {
    fn points(&self) -> Router {
        importer::provide(self.0.clone())
    }
}

fn reading(home: &Household, lan: impl Lan + 'static) -> TestApp {
    let reader = Reader::reaching(home.web.clone(), Arc::new(lan));
    TestApp::with_host(Over(reader), StubHost::with_store(home.pool.clone()))
}

fn app(home: &Household) -> TestApp {
    reading(home, Udp)
}

async fn answer(app: TestApp, method: &str, ask: Value) -> Value {
    app.post(&format!("/_port/importer/{method}"), ask)
        .await
        .json()
}

#[kroma::test]
async fn connect_answers_the_envelope_the_core_reads() {
    let home = Household::new();
    let code = mint("code");
    home.web.answers(
        post("https://plex.tv/api/v2/pins"),
        201,
        &crate::test_support::filled(PIN, &[("code", &code)]),
    );

    let answer = answer(app(&home), "connect", json!({})).await;

    assert_eq!(answer["Ok"]["status"], "pending");
    assert!(answer["Ok"]["url"]
        .as_str()
        .unwrap()
        .starts_with("https://app.plex.tv/auth#?clientID="));
    assert!(answer["Ok"]["expiresAt"].as_i64().unwrap() > 1_700_000_000);
}

#[kroma::test]
async fn every_method_of_the_point_answers_for_a_signed_in_owner() {
    let (home, sign_in) = Household::signed_in();
    let on_server = json!({ "signIn": sign_in, "server": MACHINE });
    let with = |more: Value| {
        let mut ask = on_server.clone();
        ask.as_object_mut()
            .unwrap()
            .extend(more.as_object().unwrap().clone());
        ask
    };

    let survey = answer(app(&home), "survey", on_server.clone()).await;
    let titles = answer(
        app(&home),
        "titles",
        with(json!({ "library": "1", "limit": 500 })),
    )
    .await;
    let states = answer(
        app(&home),
        "states",
        with(json!({ "library": "1", "user": "7002", "limit": 500 })),
    )
    .await;
    let plays = answer(app(&home), "plays", with(json!({ "limit": 500 }))).await;
    let unlocked = answer(
        app(&home),
        "unlock",
        with(json!({ "user": "7002", "pin": "4821" })),
    )
    .await;
    let forgotten = answer(app(&home), "forget", json!({ "signIn": sign_in })).await;

    assert_eq!(survey["Ok"]["users"].as_array().unwrap().len(), 5);
    assert_eq!(titles["Ok"]["titles"].as_array().unwrap().len(), 3);
    assert_eq!(states["Ok"]["states"].as_array().unwrap().len(), 2);
    assert_eq!(plays["Ok"]["plays"].as_array().unwrap().len(), 2);
    assert_eq!(
        unlocked,
        json!({ "Ok": { "status": "refused", "reason": "notLocked" } })
    );
    assert_eq!(forgotten, json!({ "Ok": null }));
}

#[kroma::test]
async fn a_failure_of_the_importer_is_an_err_with_the_reason() {
    let home = Household::new();

    let answer = answer(
        app(&home),
        "survey",
        json!({ "signIn": "never-kept", "server": MACHINE }),
    )
    .await;

    assert_eq!(
        answer,
        json!({ "Err": "this importer holds no such sign-in: sign in to Plex again" })
    );
}

#[kroma::test]
async fn an_ask_past_the_size_any_ask_has_is_refused_before_it_is_read() {
    let home = Household::new();
    let padding = "x".repeat(64 * 1024);

    let response = app(&home)
        .post("/_port/importer/forget", json!({ "signIn": padding }))
        .await;

    assert_eq!(response.status(), 413);
}

struct OneServerAnswers;

impl Lan for OneServerAnswers {
    fn ask(
        &self,
        _to: std::net::SocketAddr,
        _question: &[u8],
        _wait: std::time::Duration,
    ) -> std::io::Result<Vec<kroma_lan_probe::Answer>> {
        let answer = "HTTP/1.0 200 OK\r\nContent-Type: plex/media-server\r\nResource-Identifier: srv\r\nName: Den\r\nPort: 32400\r\n";
        Ok(vec![("192.168.1.2:32414".parse().unwrap(), answer.as_bytes().to_vec())])
    }
}

#[kroma::test]
async fn discover_answers_the_servers_found_on_the_network() {
    let home = Household::new();
    let app = reading(&home, OneServerAnswers);

    let answered = answer(app, "discover", json!({ "waitMs": 500 })).await;

    assert_eq!(
        answered,
        json!({ "Ok": { "servers": [{ "id": "srv", "name": "Den", "address": "http://192.168.1.2:32400" }] } })
    );
}

mod conformance;
