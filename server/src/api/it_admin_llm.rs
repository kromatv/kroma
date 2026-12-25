use axum::http::{HeaderMap, StatusCode};
use axum::routing::{get, post};
use axum::{Json, Router};
use serde_json::{json, Value};

use crate::api::test_support::{stub_service, test_app, TestApp};

fn provider(id: &str, name: &str, model: &str) -> Value {
    json!({
        "id": id, "name": name, "provider": "openrouter", "baseUrl": "", "model": model,
        "temperature": 0.5, "maxTokens": 900, "reasoning": false,
    })
}

#[tokio::test]
async fn a_saved_provider_comes_back_with_its_spare_model_and_without_its_key() {
    let t = test_app();
    let mut saved = provider("", "Home", "vendor/main:free");
    saved["spareModel"] = json!("vendor/spare");
    saved["apiKey"] = json!("sk-secret");
    let body = json!({ "enabled": true, "defaultIndex": 0, "providers": [saved] });

    let (status, _) = t.owner().put("/api/admin/llm", body).await;
    let (_, config) = t.owner().get("/api/admin/llm").await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(config["enabled"], true);
    assert_eq!(config["defaultId"], "p0");
    assert_eq!(
        config["providers"],
        json!([{
            "id": "p0", "name": "Home", "provider": "openrouter", "baseUrl": "",
            "model": "vendor/main:free", "spareModel": "vendor/spare", "hasApiKey": true,
            "temperature": 0.5, "maxTokens": 900, "reasoning": false,
        }])
    );
}

#[tokio::test]
async fn a_new_provider_never_takes_the_id_of_one_already_there() {
    let t = test_app();
    let mut unnamed_kind = provider("", "New", "m");
    unnamed_kind["provider"] = json!(" ");
    let providers = json!([unnamed_kind, provider("p0", "Old", "m")]);
    let body = json!({ "enabled": true, "defaultIndex": 1, "providers": providers });

    t.owner().put("/api/admin/llm", body).await;
    let (_, config) = t.owner().get("/api/admin/llm").await;

    assert_eq!(config["defaultId"], "p0");
    assert_eq!(config["providers"][0]["id"], "p1");
    assert_eq!(config["providers"][0]["provider"], "openai");
    assert_eq!(config["providers"][0]["spareModel"], "");
    assert_eq!(config["providers"][1]["id"], "p0");
}

/// A model service that lists the key it was called with, and answers with it.
async fn model_service() -> String {
    fn key(headers: &HeaderMap) -> &str {
        headers["authorization"].to_str().unwrap()
    }
    let listed =
        |headers: HeaderMap| async move { Json(json!({ "data": [{ "id": key(&headers) }] })) };
    let answered = |headers: HeaderMap| async move {
        Json(json!({ "choices": [{ "message": { "content": key(&headers) } }] }))
    };
    let routes = Router::new()
        .route("/models", get(listed))
        .route("/chat/completions", post(answered));
    stub_service(routes).await
}

async fn with_two_providers(base: &str) -> TestApp {
    let t = test_app();
    let providers = ["first", "second"]
        .map(|name| json!({ "name": name, "baseUrl": base, "model": name, "apiKey": name }));
    let body = json!({ "enabled": true, "defaultIndex": 0, "providers": providers });
    t.owner().put("/api/admin/llm", body).await;
    t
}

#[tokio::test]
async fn a_form_field_left_blank_is_read_from_the_provider_it_edits_or_the_default_one() {
    let t = with_two_providers(&model_service().await).await;

    for (form, key) in [
        (json!({ "id": "p1" }), "Bearer second"),
        (json!({ "id": "p1", "apiKey": " " }), "Bearer second"),
        (json!({ "id": "p1", "apiKey": "typed" }), "Bearer typed"),
        (json!({ "id": "removed" }), "Bearer first"),
        (json!({}), "Bearer first"),
    ] {
        let (_, listed) = t.owner().post("/api/admin/llm/models", form.clone()).await;
        assert_eq!(listed, json!({ "models": [key] }), "{form}");
    }
}

#[tokio::test]
async fn a_provider_under_test_says_what_it_answered_or_what_it_lacks() {
    let base = model_service().await;
    let t = with_two_providers(&base).await;

    let (_, tested) = t
        .owner()
        .post("/api/admin/llm/test", json!({ "id": "p1" }))
        .await;
    let (_, lacking) = t
        .owner()
        .post("/api/admin/llm/test", json!({ "baseUrl": "" }))
        .await;

    let answer = format!("openai second @ {base}/chat/completions → Bearer second");
    assert_eq!(tested, json!({ "ok": true, "message": answer }));
    assert_eq!(lacking["ok"], false);
}

#[tokio::test]
async fn a_service_that_does_not_answer_is_named_in_place_of_its_models() {
    let t = with_two_providers("http://127.0.0.1:9").await;

    let (_, listed) = t.owner().post("/api/admin/llm/models", json!({})).await;
    let (_, tested) = t.owner().post("/api/admin/llm/test", json!({})).await;

    assert_eq!(listed["models"], json!([]));
    assert!(listed["error"].is_string(), "{listed}");
    assert_eq!(tested["ok"], false);
}
