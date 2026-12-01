use std::sync::{Arc, Mutex};

use axum::extract::State;
use axum::http::{HeaderMap, StatusCode};
use axum::routing::get;
use axum::{Json, Router};
use serde_json::{Value, json};

use super::*;
use crate::test_serve::{blocking, serve};

#[derive(Debug, PartialEq, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct Notes {
    limit: u32,
    api_key: Option<String>,
}

#[derive(Debug, PartialEq, serde::Deserialize)]
#[serde(default)]
struct Defaulted {
    limit: u32,
}

impl Default for Defaulted {
    fn default() -> Self {
        Self { limit: 10 }
    }
}

type Held = Arc<Mutex<Value>>;

async fn answer(State(held): State<Held>, headers: HeaderMap) -> Result<Json<Value>, StatusCode> {
    match headers.get("authorization").and_then(|v| v.to_str().ok()) {
        Some("Bearer test-token") => Ok(Json(held.lock().unwrap().clone())),
        _ => Err(StatusCode::UNAUTHORIZED),
    }
}

async fn core_holding(held: &Held) -> String {
    let router = Router::new().route("/api/_host/config", get(answer));
    let resolve = serve(router, held.clone()).await;
    resolve().unwrap().0
}

async fn notes_from(core: &str, token: &str) -> Result<Notes, ConfigError> {
    let (core, token) = (core.to_string(), token.to_string());
    blocking(move || read_from::<Notes>(&core, &token)).await
}

#[tokio::test]
async fn a_module_reads_its_defaults_then_the_value_the_admin_saved() {
    let held: Held = Arc::new(Mutex::new(json!({ "limit": 10 })));
    let core = core_holding(&held).await;

    let before = notes_from(&core, "test-token").await.unwrap();
    *held.lock().unwrap() = json!({ "limit": 25, "apiKey": "k-123" });
    let after = notes_from(&core, "test-token").await.unwrap();

    assert_eq!(
        before,
        Notes {
            limit: 10,
            api_key: None
        }
    );
    assert_eq!(
        after,
        Notes {
            limit: 25,
            api_key: Some("k-123".into())
        }
    );
}

#[tokio::test]
async fn a_core_that_predates_module_settings_leaves_each_field_to_its_serde_default() {
    let resolve = serve(Router::new(), ()).await;
    let core = resolve().unwrap().0;

    let read = blocking(move || read_from::<Defaulted>(&core, "test-token")).await;

    assert_eq!(read.unwrap(), Defaulted { limit: 10 });
}

#[tokio::test]
async fn a_token_the_core_does_not_know_is_refused() {
    let core = core_holding(&Arc::new(Mutex::new(json!({ "limit": 10 })))).await;

    let read = notes_from(&core, "not-mine").await;

    assert!(matches!(read, Err(ConfigError::Refused(401))));
}

#[tokio::test]
async fn values_that_do_not_fit_the_type_say_so() {
    let core = core_holding(&Arc::new(Mutex::new(json!({ "limit": "ten" })))).await;

    let read = notes_from(&core, "test-token").await;

    assert!(matches!(read, Err(ConfigError::Mismatch(_))));
}

fn vars(set: &'static [(&'static str, &'static str)]) -> impl Fn(&str) -> Option<String> {
    move |name| set.iter().find(|(key, _)| *key == name).map(|(_, value)| value.to_string())
}

#[test]
fn the_core_is_asked_with_the_module_token_before_the_host_token() {
    let both = vars(&[
        ("KROMA_CORE_URL", "http://core"),
        ("KROMA_MODULE_TOKEN", "module"),
        ("KROMA_HOST_TOKEN", "host"),
    ]);
    let host_only = vars(&[("KROMA_CORE_URL", "http://core"), ("KROMA_HOST_TOKEN", "host")]);

    let first = core_address(both).unwrap();
    let second = core_address(host_only).unwrap();

    assert_eq!(first, ("http://core".to_string(), "module".to_string()));
    assert_eq!(second, ("http://core".to_string(), "host".to_string()));
}

#[test]
fn a_module_with_no_core_to_ask_names_what_is_missing() {
    let no_token = vars(&[("KROMA_CORE_URL", "http://core")]);
    let no_core = vars(&[("KROMA_MODULE_TOKEN", "module")]);

    let without_token = core_address(no_token).unwrap_err().to_string();
    let without_core = core_address(no_core).unwrap_err().to_string();

    assert_eq!(without_token, "the core could not be asked: KROMA_HOST_TOKEN is not set");
    assert_eq!(without_core, "the core could not be asked: KROMA_CORE_URL is not set");
}

#[test]
fn each_failure_says_what_went_wrong() {
    let mismatch = serde_json::from_str::<u32>("\"ten\"").unwrap_err();

    let refused = ConfigError::Refused(403).to_string();
    let unfit = ConfigError::Mismatch(mismatch).to_string();

    assert_eq!(refused, "the core answered 403");
    assert!(unfit.starts_with("the settings do not fit: invalid type"));
}
