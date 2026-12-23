use std::collections::VecDeque;
use std::sync::Mutex;

use axum::extract::State;
use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::Router;
use kroma_pass::{Identity, Pass, Purpose};
use serde_json::{json, Value};
use tokio::net::TcpListener;
use tokio::time::{sleep, timeout};

use super::*;
use crate::Config;

type Answers = Mutex<VecDeque<(StatusCode, String)>>;

#[derive(Default)]
struct Service {
    heard: Mutex<Vec<Value>>,
    answers: Answers,
}

async fn hear(State(service): State<Arc<Service>>, body: String) -> Response {
    let report = serde_json::from_str(&body).unwrap();
    service.heard.lock().unwrap().push(report);
    let answer = service.answers.lock().unwrap().pop_front();
    answer
        .unwrap_or((StatusCode::OK, json!({ "limits": [] }).to_string()))
        .into_response()
}

struct Fixture {
    relay: Arc<Relay>,
    service: Arc<Service>,
    reporter: Reporter,
}

fn key() -> Identity {
    Identity::from_seed(&[4; 32]).unwrap()
}

async fn fixture(answers: Vec<(StatusCode, String)>) -> Fixture {
    let _ = rustls::crypto::aws_lc_rs::default_provider().install_default();
    let service = Arc::new(Service {
        answers: Mutex::new(answers.into()),
        ..Service::default()
    });
    let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
    let to = format!("http://{}/usage", listener.local_addr().unwrap());
    let app = Router::new()
        .route("/usage", post(hear))
        .with_state(service.clone());
    tokio::spawn(async move { axum::serve(listener, app).await });
    let relay = Relay::new(&Config::of_a_test(), key());
    Fixture {
        reporter: Reporter::new(relay.clone(), to).unwrap(),
        relay,
        service,
    }
}

impl Fixture {
    fn carry(&self, bytes: usize) {
        let licence = self.relay.licences.of(&Pass {
            lic: "one".into(),
            srv: key().public(),
            iat: now(),
            exp: now() + 60,
            bps: None,
            hosts: vec![],
        });
        licence.carried(bytes);
    }

    fn heard(&self) -> Vec<Value> {
        let read = |report: &Value| {
            let payload = report["payload"].as_str().unwrap();
            let signature = report["signature"].as_str().unwrap();
            key()
                .public()
                .verify(Purpose::Usage, &[payload.as_bytes()], signature)
                .unwrap();
            serde_json::from_str(payload).unwrap()
        };
        self.service
            .heard
            .lock()
            .unwrap()
            .iter()
            .map(read)
            .collect()
    }
}

#[tokio::test]
async fn a_report_says_how_many_bytes_each_licence_moved_and_nothing_else() {
    let mut f = fixture(vec![]).await;
    f.carry(1200);

    f.reporter.tell().await.unwrap();
    f.reporter.tell().await.unwrap();

    let heard = f.heard();
    assert_eq!(heard[0]["usage"], json!([{ "lic": "one", "bytes": 1200 }]));
    assert_eq!(heard[1]["usage"], json!([]), "a quiet minute says so");
    let mut said: Vec<_> = heard[0].as_object().unwrap().keys().collect();
    said.sort();
    assert_eq!(said, ["batch", "ts", "usage"]);
}

#[tokio::test]
async fn a_report_without_an_answer_goes_again_as_it_was_and_the_next_one_after_it() {
    let broken = (StatusCode::BAD_GATEWAY, String::new());
    let mut f = fixture(vec![broken]).await;
    f.carry(1200);

    assert!(f.reporter.tell().await.is_err());
    f.carry(300);
    f.reporter.tell().await.unwrap();
    f.reporter.tell().await.unwrap();

    let heard = f.heard();
    assert_eq!(heard[0], heard[1]);
    assert_eq!(heard[2]["usage"], json!([{ "lic": "one", "bytes": 300 }]));
    assert_ne!(heard[2]["batch"], heard[0]["batch"]);
}

#[tokio::test]
async fn a_report_the_service_refuses_does_not_hold_back_the_next_one() {
    let refused = (StatusCode::BAD_REQUEST, String::new());
    let mut f = fixture(vec![refused]).await;
    f.carry(1200);

    assert!(f.reporter.tell().await.is_err());
    f.carry(300);
    f.reporter.tell().await.unwrap();

    assert_eq!(f.heard()[1]["usage"][0]["bytes"], 300);
}

#[tokio::test]
async fn an_answer_blocks_a_licence_and_one_that_makes_no_sense_changes_nothing() {
    let blocks = json!({ "limits": [{ "lic": "one", "bps": null, "blocked": true }] });
    let answers = [&json!({ "limit": 1 }), &blocks]
        .map(|answer| (StatusCode::OK, answer.to_string()))
        .to_vec();
    let mut f = fixture(answers).await;
    f.carry(1200);
    let licence = f.relay.licences.of(&Pass {
        lic: "one".into(),
        srv: key().public(),
        iat: 0,
        exp: 1,
        bps: None,
        hosts: vec![],
    });

    assert!(f.reporter.tell().await.is_err());
    assert!(!licence.is_blocked());
    f.reporter.tell().await.unwrap();

    assert!(licence.is_blocked());
}

#[tokio::test]
async fn an_answer_without_end_is_not_read_to_the_end() {
    let long = (StatusCode::OK, " ".repeat(LONGEST_ANSWER + 1));
    let mut f = fixture(vec![long]).await;
    f.carry(1200);

    let told = f.reporter.tell().await.unwrap_err();

    assert!(told.to_string().contains("too long"), "{told}");
}

#[tokio::test]
async fn reports_go_on_after_one_that_failed() {
    let broken = (StatusCode::BAD_GATEWAY, String::new());
    let f = fixture(vec![broken]).await;
    f.carry(1200);

    let running = tokio::spawn(f.reporter.run(Duration::from_millis(5)));
    let twice = async {
        while f.service.heard.lock().unwrap().len() < 2 {
            sleep(Duration::from_millis(5)).await;
        }
    };
    let told = timeout(Duration::from_secs(8), twice).await;
    running.abort();

    assert!(told.is_ok());
}

#[tokio::test]
async fn a_relay_that_starts_is_heard_at_once() {
    let f = fixture(vec![]).await;

    let running = tokio::spawn(f.reporter.run(Duration::from_secs(3600)));
    let once = async {
        while f.service.heard.lock().unwrap().is_empty() {
            sleep(Duration::from_millis(5)).await;
        }
    };
    let told = timeout(Duration::from_secs(8), once).await;
    running.abort();

    assert!(told.is_ok());
}
