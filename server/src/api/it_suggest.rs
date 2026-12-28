use std::collections::HashMap;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::Arc;
use std::time::Duration;

use axum::http::StatusCode;
use axum::routing::post;
use axum::{Json, Router};
use serde_json::json;
use tokio::sync::Notify;

use crate::api::test_support::{
    demo_item_id, demo_show_id, household_where_the_viewer_only_sees_films, raw,
    seed_playable_item, store_settings, stub_service, test_app, TestApp,
};
use crate::db;

fn configure_an_llm_at(t: &TestApp, base: &str) {
    let settings = [
        ("llmEnabled", json!(true)),
        ("llmProvider", json!("openai")),
        ("llmBaseUrl", json!(base)),
        ("llmModel", json!("test-model")),
        ("llmApiKey", json!("test-key")),
    ];
    store_settings(t, &settings);
}

fn configure_an_llm_nobody_answers_at(t: &TestApp) {
    configure_an_llm_at(t, "http://127.0.0.1:9");
}

async fn model_answering_after_two(polls: Arc<Notify>) -> (String, Arc<AtomicUsize>) {
    let picked = json!({ "reason": { "en": "They rhyme." }, "members": [1, 2, 3, 4] });
    let said = json!({ "choices": [{ "message": { "content": picked.to_string() } }] });
    let asked = Arc::new(AtomicUsize::new(0));
    let asks = asked.clone();
    let answer = move || async move {
        asks.fetch_add(1, Ordering::SeqCst);
        polls.notified().await;
        polls.notified().await;
        Json(said)
    };
    let model = Router::new().route("/chat/completions", post(answer));
    (stub_service(model).await, asked)
}

async fn read_in(t: &TestApp, seed: &str, language: &str) -> serde_json::Value {
    let uri = format!("/api/items/{seed}/ai-suggest");
    let headers = [("accept-language", language)];
    raw(&t.app, "GET", &uri, Some(&t.token), None, &headers)
        .await
        .2
}

#[tokio::test]
async fn a_cached_suggestion_drops_titles_from_libraries_the_caller_cannot_see() {
    let h = household_where_the_viewer_only_sees_films();
    let film = demo_item_id("The Matrix");
    let hidden_show = demo_show_id("The Office");
    db::set_suggestion(
        &h.app.state.db,
        &film,
        &[hidden_show.clone(), film.clone()],
        &HashMap::new(),
        &["en", "fr"],
    )
    .unwrap();

    let (status, body) = h
        .app
        .signed_in(&h.viewer)
        .get(&format!("/api/items/{film}/ai-suggest"))
        .await;

    assert_eq!(status, StatusCode::OK);
    let ids: Vec<&str> = body["items"]
        .as_array()
        .expect("items")
        .iter()
        .filter_map(|entry| {
            entry["item"]["id"]
                .as_str()
                .or_else(|| entry["show"]["id"].as_str())
        })
        .collect();
    assert!(!ids.contains(&hidden_show.as_str()), "{ids:?}");
}

#[tokio::test]
async fn a_hidden_seed_answers_like_an_unknown_one() {
    let h = household_where_the_viewer_only_sees_films();
    let hidden_show = demo_show_id("The Office");
    let film = demo_item_id("The Matrix");
    db::set_suggestion(
        &h.app.state.db,
        &hidden_show,
        &[film],
        &HashMap::new(),
        &["en", "fr"],
    )
    .unwrap();

    let (status, body) = h
        .app
        .signed_in(&h.viewer)
        .get(&format!("/api/items/{hidden_show}/ai-suggest"))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["items"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn a_seed_the_catalogue_does_not_hold_is_terminal_and_caches_nothing() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/items/no-such-item/ai-suggest").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], "ai:suggest");
    assert_eq!(body["items"].as_array().map(Vec::len), Some(0));
    assert!(db::get_suggestion(&t.state.db, "no-such-item")
        .unwrap()
        .is_none());
}

#[tokio::test]
async fn a_seed_with_nothing_cached_yet_answers_null_so_the_client_keeps_polling() {
    let t = test_app();
    configure_an_llm_nobody_answers_at(&t);
    let id = demo_item_id("The Matrix");

    let (status, body) = t.owner().get(&format!("/api/items/{id}/ai-suggest")).await;

    assert_eq!(status, StatusCode::OK);
    assert!(body.is_null(), "{body}");
}

#[tokio::test]
async fn a_title_polled_while_the_model_thinks_is_asked_about_once_then_served_its_answer() {
    let t = test_app();
    let seed = seed_playable_item(&t.state, "Clip", b"not really a film");
    let polls = Arc::new(Notify::new());
    let (model, asked) = model_answering_after_two(polls.clone()).await;
    configure_an_llm_at(&t, &model);

    let mut served = read_in(&t, &seed, "en").await;
    while served.is_null() {
        polls.notify_waiters();
        tokio::time::sleep(Duration::from_millis(10)).await;
        served = read_in(&t, &seed, "en").await;
    }

    assert_eq!(served["reason"], "They rhyme.");
    assert_eq!(served["items"].as_array().map(Vec::len), Some(4));
    assert_eq!(asked.load(Ordering::SeqCst), 1);
}

#[tokio::test]
async fn a_server_without_an_llm_answers_an_empty_section_instead_of_pending() {
    let t = test_app();
    let id = demo_item_id("The Matrix");

    let (status, body) = t.owner().get(&format!("/api/items/{id}/ai-suggest")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["id"], "ai:suggest");
    assert_eq!(body["items"].as_array().map(Vec::len), Some(0));
    assert!(db::get_suggestion(&t.state.db, &id).unwrap().is_none());
}

#[tokio::test]
async fn a_reader_of_a_regional_locale_is_served_the_row_asked_for_its_language() {
    let t = test_app();
    configure_an_llm_nobody_answers_at(&t);
    let seed = demo_item_id("Sintel");
    let member = demo_item_id("Islands");
    db::set_suggestion(&t.state.db, &seed, &[member], &HashMap::new(), &["fr"]).unwrap();

    let body = read_in(&t, &seed, "fr-CH").await;

    assert_eq!(body["items"].as_array().map(Vec::len), Some(1), "{body}");
}

#[tokio::test]
async fn a_row_never_asked_for_the_readers_language_is_a_miss() {
    let t = test_app();
    configure_an_llm_nobody_answers_at(&t);
    let seed = demo_item_id("Big Buck Bunny");
    let member = demo_item_id("Islands");
    db::set_suggestion(&t.state.db, &seed, &[member], &HashMap::new(), &["fr"]).unwrap();

    let body = read_in(&t, &seed, "en").await;

    assert!(body.is_null(), "{body}");
}

#[tokio::test]
async fn a_row_never_asked_for_the_readers_language_is_served_as_it_is_without_a_model() {
    let t = test_app();
    let seed = demo_item_id("Mountains");
    let member = demo_item_id("Islands");
    db::set_suggestion(&t.state.db, &seed, &[member], &HashMap::new(), &["fr"]).unwrap();

    let body = read_in(&t, &seed, "en").await;

    assert_eq!(body["items"].as_array().map(Vec::len), Some(1), "{body}");
}

#[tokio::test]
async fn a_title_that_had_no_suggestion_is_asked_about_again_a_day_later() {
    let t = test_app();
    configure_an_llm_nobody_answers_at(&t);
    let film = demo_item_id("Spirited Away");
    db::set_suggestion(&t.state.db, &film, &[], &HashMap::new(), &["en"]).unwrap();

    let same_day = read_in(&t, &film, "en").await;
    t.state
        .db
        .get()
        .unwrap()
        .execute("UPDATE item_suggestions SET updated_at = 0", [])
        .unwrap();
    let later = read_in(&t, &film, "en").await;

    assert_eq!(same_day["items"], json!([]));
    assert!(later.is_null(), "{later}");
}
