use axum::http::StatusCode;
use serde_json::{Value, json};

use super::it_online_subs::{generation_by, member, track_on};
use crate::api::test_support::{
    TestApp, demo_item_id, seed_playable_item, send, store_settings, test_app,
};
use crate::services::subtitles::GenMode;

fn with_a_language_model() -> (TestApp, String) {
    let t = test_app();
    store_settings(
        &t,
        &[
            ("llmEnabled", json!(true)),
            ("llmBaseUrl", json!("http://127.0.0.1:9")),
            ("llmModel", json!("test")),
        ],
    );
    let clip = seed_playable_item(&t.state, "Clip", b"not really a film");
    (t, clip)
}

async fn ask(t: &TestApp, (item, session): (&str, &str), body: Value) -> (StatusCode, Value) {
    let uri = format!("/api/items/{item}/subtitles/generate");
    send(&t.app, "POST", &uri, Some(session), Some(body)).await
}

#[tokio::test]
async fn a_spoken_language_label_past_forty_characters_is_refused() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let body = json!({ "lang": "Français", "spokenLang": "x".repeat(41) });

    let (status, answer) = ask(&t, (&film, &t.token), body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["error"], json!("invalid language"));
}

#[tokio::test]
async fn an_item_with_no_media_file_has_nothing_to_transcribe() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let body = json!({ "lang": "Français", "spokenLang": "English" });

    let (status, answer) = ask(&t, (&film, &t.token), body).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(answer["error"], json!("no media file for item"));
}

#[tokio::test]
async fn transcribing_without_the_whisper_module_says_so() {
    let t = test_app();
    let clip = seed_playable_item(&t.state, "Clip", b"not really a film");
    let body = json!({ "mode": "transcribe", "lang": "Français" });

    let (status, answer) = ask(&t, (&clip, &t.token), body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        answer["error"],
        json!("the Whisper module is not installed or not running")
    );
}

#[tokio::test]
async fn translating_without_a_language_model_says_so() {
    let t = test_app();
    let clip = seed_playable_item(&t.state, "Clip", b"not really a film");
    let body = json!({ "mode": "translate", "lang": "Français" });

    let (status, answer) = ask(&t, (&clip, &t.token), body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(
        answer["error"],
        json!("no LLM provider configured for translation (admin IA page)")
    );
}

#[tokio::test]
async fn a_member_cannot_replace_a_track_that_already_exists() {
    let (t, clip) = with_a_language_model();
    let (_, viewer) = member(&t, "viewer");
    track_on(&t, &clip, &GenMode::Translate.track_id(&clip, "Français"));
    let body = json!({ "mode": "translate", "lang": "Français" });

    let (status, answer) = ask(&t, (&clip, &viewer), body).await;

    assert_eq!(status, StatusCode::CONFLICT);
    assert_eq!(answer["error"], json!("this track already exists"));
    assert!(t.state.subtitle_gen.views_for(&clip).is_empty());
}

#[tokio::test]
async fn a_member_already_generating_is_told_to_wait() {
    let (t, clip) = with_a_language_model();
    let (viewer_id, viewer) = member(&t, "viewer");
    let _running = generation_by(&t, &clip, &viewer_id);
    let body = json!({ "mode": "translate", "lang": "Deutsch" });

    let (status, answer) = ask(&t, (&clip, &viewer), body).await;

    assert_eq!(status, StatusCode::TOO_MANY_REQUESTS);
    assert_eq!(
        answer["error"],
        json!("a subtitle generation is already running")
    );
}

#[tokio::test]
async fn asking_for_a_generation_already_running_joins_it() {
    let (t, clip) = with_a_language_model();
    let (viewer_id, _) = member(&t, "viewer");
    let running = generation_by(&t, &clip, &viewer_id);
    let body = json!({ "mode": "translate", "lang": "Français" });

    let (status, answer) = ask(&t, (&clip, &t.token), body).await;

    assert_eq!(status, StatusCode::ACCEPTED);
    assert_eq!(answer["genId"], json!(running.id()));
}
