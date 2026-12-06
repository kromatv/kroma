use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{
    TestApp, demo_item_id, get, household_where_the_viewer_only_sees_films, seed_session, send,
    test_app, text, ticketed,
};
use crate::db;
use crate::model::Permission;
use crate::services::subtitles::{Admission, GenRequest};

pub(super) fn track_on(app: &TestApp, item_id: &str, id: &str) -> String {
    let path = app.state.config.data_dir.join(format!("{id}.vtt"));
    std::fs::write(&path, "WEBVTT\n\n00:00.000 --> 00:01.000\nhidden line\n").unwrap();
    db::insert_downloaded_sub(
        &app.state.db,
        &db::DownloadedSub {
            id: id.into(),
            item_id: item_id.into(),
            language: Some("fr".into()),
            label: "Francais".into(),
            provider: "whisper".into(),
            path: path.to_string_lossy().into_owned(),
        },
    )
    .unwrap();
    path.to_string_lossy().into_owned()
}

#[tokio::test]
async fn a_hidden_items_track_is_not_served_under_a_visible_item() {
    let h = household_where_the_viewer_only_sees_films();
    track_on(&h.app, &h.episode, "hidden-track");
    let film = demo_item_id("The Matrix");

    let uri = ticketed(
        &format!("/api/items/{film}/subtitles/dl/hidden-track.vtt"),
        &h.ticket,
    );
    let (status, _) = text(&h.app.app, "GET", &uri, None, None).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_hidden_items_tracks_are_not_listed() {
    let h = household_where_the_viewer_only_sees_films();
    track_on(&h.app, &h.episode, "hidden-track");

    let (status, _) = get(
        &h.app.app,
        &format!("/api/items/{}/subtitles/downloaded", h.episode),
        Some(&h.viewer),
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_track_cannot_be_deleted_through_another_item() {
    let h = household_where_the_viewer_only_sees_films();
    let path = track_on(&h.app, &h.episode, "hidden-track");
    let film = demo_item_id("The Matrix");

    let (status, _) = send(
        &h.app.app,
        "DELETE",
        &format!("/api/items/{film}/subtitles/downloaded/hidden-track"),
        Some(&h.app.token),
        None,
    )
    .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(std::path::Path::new(&path).exists());
}

#[tokio::test]
async fn a_visible_items_track_is_still_served() {
    let h = household_where_the_viewer_only_sees_films();
    let film = demo_item_id("The Matrix");
    track_on(&h.app, &film, "film-track");

    let uri = ticketed(
        &format!("/api/items/{film}/subtitles/dl/film-track.vtt"),
        &h.ticket,
    );
    let (status, _) = text(&h.app.app, "GET", &uri, None, None).await;

    assert_eq!(status, StatusCode::OK);
}

pub(super) fn member(t: &TestApp, tag: &str) -> (String, String) {
    seed_session(
        &t.state,
        &format!("{tag}@test.dev"),
        tag,
        &[Permission::Playback],
    )
}

pub(super) fn generation_by(t: &TestApp, item_id: &str, starter: &str) -> crate::services::subtitles::Handle {
    let asked = GenRequest {
        item_id,
        mode: "translate",
        lang: "Français",
        starter,
    };
    match t.state.subtitle_gen.admit(asked) {
        Admission::Started(handle) => handle,
        _ => panic!("the generation was not started"),
    }
}

#[tokio::test]
async fn only_an_account_with_library_manage_deletes_a_shared_track() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let path = track_on(&t, &film, "film-track");
    let (_, viewer) = member(&t, "viewer");
    let uri = format!("/api/items/{film}/subtitles/downloaded/film-track");

    let by_viewer = send(&t.app, "DELETE", &uri, Some(&viewer), None).await.0;
    let kept = std::path::Path::new(&path).exists();
    let by_owner = send(&t.app, "DELETE", &uri, Some(&t.token), None).await.0;

    assert_eq!(by_viewer, StatusCode::FORBIDDEN);
    assert!(kept);
    assert_eq!(by_owner, StatusCode::NO_CONTENT);
    assert!(!std::path::Path::new(&path).exists());
}

#[tokio::test]
async fn a_generation_is_cancelled_by_the_account_that_started_it_and_no_other() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let (starter_id, starter) = member(&t, "starter");
    let (_, stranger) = member(&t, "stranger");
    let handle = generation_by(&t, &film, &starter_id);
    let uri = format!("/api/items/{film}/subtitles/generations/{}", handle.id());

    let by_stranger = send(&t.app, "DELETE", &uri, Some(&stranger), None).await.0;
    let cancelled_early = handle.cancelled();
    let by_starter = send(&t.app, "DELETE", &uri, Some(&starter), None).await.0;

    assert_eq!(by_stranger, StatusCode::FORBIDDEN);
    assert!(!cancelled_early);
    assert_eq!(by_starter, StatusCode::NO_CONTENT);
    assert!(handle.cancelled());
}

#[tokio::test]
async fn a_language_label_past_forty_characters_is_refused() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let body = json!({ "mode": "transcribe", "lang": "x".repeat(41) });
    let uri = format!("/api/items/{film}/subtitles/generate");

    let (status, answer) = send(&t.app, "POST", &uri, Some(&t.token), Some(body)).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["error"], json!("invalid language"));
    assert!(t.state.subtitle_gen.views_for(&film).is_empty());
}

#[tokio::test]
async fn the_capabilities_tell_each_caller_whether_it_may_delete_a_track() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let (_, viewer) = member(&t, "viewer");
    let uri = format!("/api/items/{film}/subtitles/capabilities");

    let (_, of_viewer) = get(&t.app, &uri, Some(&viewer)).await;
    let (_, of_owner) = get(&t.app, &uri, Some(&t.token)).await;

    assert_eq!(of_viewer["delete"], json!(false));
    assert_eq!(of_owner["delete"], json!(true));
}
