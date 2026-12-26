use axum::http::StatusCode;
use serde_json::json;

use super::creating::kids_profile;
use super::opening::{member_device, open};
use crate::api::test_support::{
    TestApp, demo_item_id, hold_at, installed_module, rate_item, test_app,
};
use crate::model::{ActionSpec, Audience, MaturityLevel, NotificationCategory, NotificationSpec};

async fn kids_session(t: &TestApp) -> (String, String) {
    let kid = kids_profile(t, "Léo").await;
    let access = member_device(t);
    let (_, opened) = open(t, (&kid, &access)).await;
    (
        kid,
        opened["token"].as_str().expect("a session").to_string(),
    )
}

async fn status(t: &TestApp, (method, uri): (&str, &str), session: &str) -> StatusCode {
    t.signed_in(session).send(method, uri, json!({})).await.0
}

async fn kids_answers(calls: &[(&str, &str)]) -> Vec<StatusCode> {
    let t = test_app();
    let (_, session) = kids_session(&t).await;
    let mut answered = Vec::new();
    for call in calls {
        answered.push(status(&t, *call, &session).await);
    }
    answered
}

async fn patch_me(t: &TestApp, session: &str, body: serde_json::Value) -> StatusCode {
    t.signed_in(session).patch("/api/auth/me", body).await.0
}

#[tokio::test]
async fn a_kids_session_says_so_until_its_level_leaves_the_kids_levels() {
    let t = test_app();
    let (kid, session) = kids_session(&t).await;

    let (_, me) = t.signed_in(&session).get("/api/auth/me").await;
    let (_, owner) = t.owner().get("/api/auth/me").await;
    hold_at(&t.state.db, &kid, MaturityLevel::Thirteen);
    let (_, raised) = t.signed_in(&session).get("/api/auth/me").await;

    assert_eq!(me["user"]["kids"], json!(true));
    assert_eq!(owner["user"]["kids"], json!(false));
    assert_eq!(raised["user"]["kids"], json!(false));
}

#[tokio::test]
async fn a_kids_session_is_refused_the_admin_the_store_requests_discovery_and_its_settings() {
    let calls = [
        ("GET", "/api/admin/users"),
        ("GET", "/api/admin/modules"),
        ("GET", "/api/requests"),
        ("GET", "/api/requests/calendar"),
        ("GET", "/api/monitoring"),
        ("GET", "/api/discover/trending"),
        ("GET", "/api/discover/search?q=dune"),
        ("PATCH", "/api/auth/me/password"),
        ("PUT", "/api/auth/me/ratings"),
        ("PATCH", "/api/auth/me/pin"),
        ("PUT", "/api/notifications/prefs"),
        ("DELETE", "/api/auth/me/sessions"),
        ("DELETE", "/api/auth/me"),
        ("POST", "/api/users/avatar"),
    ];

    let answered = kids_answers(&calls).await;

    assert_eq!(answered, vec![StatusCode::FORBIDDEN; calls.len()]);
}

#[tokio::test]
async fn a_kids_session_keeps_its_player_languages_but_not_its_name_or_picture() {
    let t = test_app();
    let (_, session) = kids_session(&t).await;

    let rename = patch_me(&t, &session, json!({ "username": "Captain" })).await;
    let dress = patch_me(&t, &session, json!({ "avatar": "hero" })).await;
    let languages = patch_me(&t, &session, json!({ "subtitleLanguage": "fr" })).await;

    assert_eq!(rename, StatusCode::FORBIDDEN);
    assert_eq!(dress, StatusCode::FORBIDDEN);
    assert_eq!(languages, StatusCode::OK);
}

#[tokio::test]
async fn a_session_that_changes_its_language_is_still_told_whether_it_is_a_kids_one() {
    let t = test_app();
    let (_, session) = kids_session(&t).await;
    let german = json!({ "language": "de" });

    let (_, kid) = t
        .signed_in(&session)
        .patch("/api/auth/me", german.clone())
        .await;
    let (_, owner) = t.owner().patch("/api/auth/me", german).await;

    assert_eq!(
        (&kid["user"]["kids"], &kid["user"]["language"]),
        (&json!(true), &json!("de"))
    );
    assert_eq!(owner["user"]["kids"], json!(false));
}

#[tokio::test]
async fn a_kids_session_sees_no_module_and_reaches_no_module_route() {
    let t = test_app();
    let (_, session) = kids_session(&t).await;

    let (_, modules) = t.signed_in(&session).get("/api/modules").await;
    let routed = status(
        &t,
        ("GET", "/api/module/tv.kroma.trailers/anything"),
        &session,
    )
    .await;

    assert_eq!(modules, json!([]));
    assert_eq!(routed, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_kids_session_reaches_no_module_route_through_a_notification_button() {
    let t = test_app();
    let (kid, session) = kids_session(&t).await;
    let spec =
        NotificationSpec::custom(NotificationCategory::System, "Join", "Ana is watching").action(
            ActionSpec::api("join", "/api/module/tv.kroma.trailers/join"),
        );
    crate::services::notify::emit(&t.state, &Audience::user(&kid), &spec);
    let (_, inbox) = t.signed_in(&session).get("/api/notifications").await;
    let id = inbox["notifications"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let pressed = status(
        &t,
        ("POST", &format!("/api/notifications/{id}/actions/join")),
        &session,
    )
    .await;

    assert_eq!(pressed, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_kids_session_lists_no_module_action_and_runs_none() {
    let t = test_app();
    let (_, session) = kids_session(&t).await;
    let ui = r#", "ui": { "title.actions": [{ "id": "report", "label": "report", "call": "/report" }] }"#;
    installed_module(&t, "tv.kroma.subs", ui);
    t.supervisor.stand_in("tv.kroma.subs", axum::Router::new());

    let (_, listed) = t.signed_in(&session).get("/api/ui/actions").await;
    let ran = status(
        &t,
        ("POST", "/api/ui/actions/tv.kroma.subs/report"),
        &session,
    )
    .await;

    assert_eq!(listed, json!({ "actions": [] }));
    assert_eq!(ran, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn search_stays_on_and_finds_only_what_the_profile_may_see() {
    let t = test_app();
    let (_, session) = kids_session(&t).await;
    rate_item(&t.state.db, &demo_item_id("Spirited Away"), &[("US", "G")]);
    rate_item(
        &t.state.db,
        &demo_item_id("Blade Runner 2049"),
        &[("US", "R")],
    );

    let (status, spirited) = t.signed_in(&session).get("/api/search?q=Spirited").await;
    let (_, blade) = t.signed_in(&session).get("/api/search?q=Blade").await;

    assert_eq!(status, StatusCode::OK);
    assert_ne!(spirited["results"], json!([]));
    assert_eq!(blade["results"], json!([]));
}

#[tokio::test]
async fn a_kids_profile_takes_no_right_beyond_watching() {
    let t = test_app();
    let kid = kids_profile(&t, "Léo").await;

    let rights = json!({ "permissions": ["playback", "requests.create"] });
    let uri = format!("/api/admin/users/{kid}");
    let (status, _) = t.owner().patch(&uri, rights).await;

    assert_eq!(status, StatusCode::CONFLICT);
}

#[tokio::test]
async fn a_kids_session_cannot_start_a_subtitle_generation() {
    let t = test_app();
    let (_, session) = kids_session(&t).await;
    let item = demo_item_id("Big Buck Bunny");
    rate_item(&t.state.db, &item, &[("US", "G")]);
    let body = json!({ "mode": "transcribe", "lang": "Français" });
    let uri = format!("/api/items/{item}/subtitles/generate");

    let (status, _) = t.signed_in(&session).post(&uri, body).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(t.state.subtitle_gen.views_for(&item).is_empty());
}
