use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{
    TestApp, demo_item_id, household_where_the_viewer_only_sees_films, media_ticket_for, test_app,
    text, ticketed,
};
use crate::db;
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

    let (status, _) = h
        .app
        .signed_in(&h.viewer)
        .get(&format!("/api/items/{}/subtitles/downloaded", h.episode))
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_track_cannot_be_deleted_through_another_item() {
    let h = household_where_the_viewer_only_sees_films();
    let path = track_on(&h.app, &h.episode, "hidden-track");
    let film = demo_item_id("The Matrix");

    let (status, _) = h
        .app
        .owner()
        .delete(&format!(
            "/api/items/{film}/subtitles/downloaded/hidden-track"
        ))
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

#[tokio::test]
async fn a_track_whose_file_is_gone_is_not_found() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    std::fs::remove_file(track_on(&t, &film, "film-track")).unwrap();
    let ticket = media_ticket_for(&t.state, &t.token);

    let uri = ticketed(
        &format!("/api/items/{film}/subtitles/dl/film-track.vtt"),
        &ticket,
    );
    let (status, answer) = text(&t.app, "GET", &uri, None, None).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(answer.contains("subtitle file missing"), "{answer}");
}

pub(super) fn generation_by(
    t: &TestApp,
    item_id: &str,
    starter: &str,
) -> crate::services::subtitles::Handle {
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
    let (_, viewer) = t.member("viewer");
    let uri = format!("/api/items/{film}/subtitles/downloaded/film-track");

    let by_viewer = t.signed_in(&viewer).delete(&uri).await.0;
    let kept = std::path::Path::new(&path).exists();
    let by_owner = t.owner().delete(&uri).await.0;

    assert_eq!(by_viewer, StatusCode::FORBIDDEN);
    assert!(kept);
    assert_eq!(by_owner, StatusCode::NO_CONTENT);
    assert!(!std::path::Path::new(&path).exists());
}

#[tokio::test]
async fn a_generation_is_cancelled_by_the_account_that_started_it_and_no_other() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let (starter_id, starter) = t.member("starter");
    let (_, stranger) = t.member("stranger");
    let handle = generation_by(&t, &film, &starter_id);
    let uri = format!("/api/items/{film}/subtitles/generations/{}", handle.id());

    let by_stranger = t.signed_in(&stranger).delete(&uri).await.0;
    let cancelled_early = handle.cancelled();
    let by_starter = t.signed_in(&starter).delete(&uri).await.0;

    assert_eq!(by_stranger, StatusCode::FORBIDDEN);
    assert!(!cancelled_early);
    assert_eq!(by_starter, StatusCode::NO_CONTENT);
    assert!(handle.cancelled());
}

#[tokio::test]
async fn a_generation_cannot_be_cancelled_through_another_item() {
    let t = test_app();
    let handle = generation_by(&t, &demo_item_id("The Matrix"), &t.user_id);
    let (other, id) = (demo_item_id("Sintel"), handle.id());

    let uri = format!("/api/items/{other}/subtitles/generations/{id}");
    let (status, _) = t.owner().delete(&uri).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert!(!handle.cancelled());
}

#[tokio::test]
async fn a_language_label_past_forty_characters_is_refused() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let body = json!({ "mode": "transcribe", "lang": "x".repeat(41) });
    let uri = format!("/api/items/{film}/subtitles/generate");

    let (status, answer) = t.owner().post(&uri, body).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(answer["error"], json!("invalid language"));
    assert!(t.state.subtitle_gen.views_for(&film).is_empty());
}

#[tokio::test]
async fn the_capabilities_tell_each_caller_whether_it_may_delete_a_track() {
    let t = test_app();
    let film = demo_item_id("The Matrix");
    let (_, viewer) = t.member("viewer");
    let uri = format!("/api/items/{film}/subtitles/capabilities");

    let (_, of_viewer) = t.signed_in(&viewer).get(&uri).await;
    let (_, of_owner) = t.owner().get(&uri).await;

    assert_eq!(of_viewer["delete"], json!(false));
    assert_eq!(of_owner["delete"], json!(true));
}
