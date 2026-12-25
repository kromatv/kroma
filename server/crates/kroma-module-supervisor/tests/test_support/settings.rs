use axum::body::Body;
use axum::http::StatusCode;
use kroma_module_host::SettingReachOf;
use kroma_module_host::testing::StubHost;
use serde_json::{Value, json};

use super::{Modules, asking};

/// `GET /_host/setting` for `key` as a string, with `token` as the bearer.
pub async fn read_setting(
    modules: &Modules,
    reach: SettingReachOf,
    host: StubHost,
    token: &str,
    key: &str,
) -> (StatusCode, String) {
    let uri = format!("/_host/setting?key={key}&kind=str&default=");
    let asked = asking("GET", &uri, Some(token))
        .body(Body::empty())
        .unwrap();
    modules.answer(reach, host, asked).await
}

/// `POST /_host/settings` with `patch`, with `token` as the bearer.
pub async fn write_settings(
    modules: &Modules,
    reach: SettingReachOf,
    host: StubHost,
    token: &str,
    patch: Value,
) -> (StatusCode, String) {
    let asked = asking("POST", "/_host/settings", Some(token))
        .header("content-type", "application/json")
        .body(Body::from(json!({ "patch": patch }).to_string()))
        .unwrap();
    modules.answer(reach, host, asked).await
}

/// The `error` a refused callback answered with.
pub fn refusal(body: &str) -> String {
    let answer: Value = serde_json::from_str(body).unwrap();
    answer["error"].as_str().unwrap().to_string()
}
