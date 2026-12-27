use std::sync::Arc;
use std::time::Duration;

use axum::http::StatusCode;
use serde_json::{Value, json};

use super::it_online_subs::{generation_by, track_on};
use crate::api::test_support::{
    HeardCalls, TestApp, demo_item_id, module_answering, seed_playable_item, store_settings,
    test_app,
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

fn with_a_transcriber(text: Value) -> (TestApp, String, HeardCalls) {
    let t = test_app();
    let clip = seed_playable_item(&t.state, "Clip", b"not really a film");
    let answer = Arc::new(move |_: &str, _: &Value| Some(text.clone()));
    let heard = module_answering(&t, ("tv.kroma.stub", "transcriber"), answer);
    (t, clip, heard)
}

async fn how_it_ended(t: &TestApp, item: &str, body: Value) -> Value {
    let (status, started) = ask(t, (item, &t.token), body).await;
    assert_eq!(status, StatusCode::ACCEPTED, "{started}");
    let uri = format!("/api/items/{item}/subtitles/generations");
    loop {
        let (_, generations) = t.owner().get(&uri).await;
        let asked = generations
            .as_array()
            .unwrap()
            .iter()
            .find(|generation| generation["id"] == started["genId"])
            .unwrap();
        if asked["status"] != "running" {
            return asked.clone();
        }
        tokio::time::sleep(Duration::from_millis(10)).await;
    }
}

async fn ask(t: &TestApp, (item, session): (&str, &str), body: Value) -> (StatusCode, Value) {
    let uri = format!("/api/items/{item}/subtitles/generate");
    t.signed_in(session).post(&uri, body).await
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
    let (_, viewer) = t.member("viewer");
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
    let (viewer_id, viewer) = t.member("viewer");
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
    let (viewer_id, _) = t.member("viewer");
    let running = generation_by(&t, &clip, &viewer_id);
    let body = json!({ "mode": "translate", "lang": "Français" });

    let (status, answer) = ask(&t, (&clip, &t.token), body).await;

    assert_eq!(status, StatusCode::ACCEPTED);
    assert_eq!(answer["genId"], json!(running.id()));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_transcription_ends_as_a_track_the_item_lists() {
    let vtt = "WEBVTT\n\n00:01.000 --> 00:02.000\nBonjour\n";
    let (t, clip, heard) = with_a_transcriber(json!(vtt));
    let body = json!({ "lang": "Français", "spokenLang": "French", "audioTrack": 1 });

    let ended = how_it_ended(&t, &clip, body).await;
    let uri = format!("/api/items/{clip}/subtitles/downloaded");
    let (_, tracks) = t.owner().get(&uri).await;

    assert_eq!(ended["status"], "done", "{ended}");
    assert_eq!(tracks[0]["label"], "Français");
    assert_eq!(tracks[0]["provider"], "whisper");
    let heard = heard.lock().unwrap();
    assert_eq!(heard[0].path, "transcriber/transcribe");
    assert_eq!(heard[0].body["track"], 1);
    assert_eq!(heard[0].body["lang"], "fr");
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_transcription_that_heard_nothing_fails_with_the_reason() {
    let (t, clip, _heard) = with_a_transcriber(Value::Null);

    let ended = how_it_ended(&t, &clip, json!({ "lang": "Français" })).await;

    assert_eq!(ended["status"], "error", "{ended}");
    assert!(
        ended["error"]
            .as_str()
            .unwrap()
            .starts_with("transcription produced no text")
    );
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_translation_with_nothing_to_translate_fails_with_the_reason() {
    let (t, clip) = with_a_language_model();
    track_on(&t, &clip, "emptied");
    std::fs::remove_file(t.state.config.data_dir.join("emptied.vtt")).unwrap();
    let sources = [
        (
            json!({}),
            "translate needs a source subtitle (sourceTrack or sourceSubId)",
        ),
        (
            json!({ "sourceSubId": "nobody" }),
            "source subtitle not found",
        ),
        (
            json!({ "sourceSubId": "emptied" }),
            "source subtitle file missing",
        ),
        (
            json!({ "sourceTrack": 0 }),
            "could not read the source subtitle track",
        ),
    ];

    for (n, (source, reason)) in sources.into_iter().enumerate() {
        let mut body = source;
        body["mode"] = json!("translate");
        body["lang"] = json!(format!("Language {n}"));

        let ended = how_it_ended(&t, &clip, body).await;

        assert_eq!(ended["error"], reason);
    }
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_translation_says_whether_the_database_or_the_model_failed() {
    let (t, clip) = with_a_language_model();
    track_on(&t, &clip, "kept");
    let source = |lang: &str| json!({ "mode": "translate", "lang": lang, "sourceSubId": "kept" });

    let unanswered = how_it_ended(&t, &clip, source("Français")).await;
    t.sql("DROP TABLE downloaded_subtitles");
    let unread = how_it_ended(&t, &clip, source("Deutsch")).await;

    let unanswered = unanswered["error"].as_str().unwrap();
    assert!(unanswered.starts_with("LLM request failed"), "{unanswered}");
    assert_eq!(
        unread["error"],
        "could not read the source subtitle from the database"
    );
}
