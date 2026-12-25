use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::test_app;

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
