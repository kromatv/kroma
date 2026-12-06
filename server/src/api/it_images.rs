//! Integration tests for the artwork endpoints (`images.rs`): the poster
//! redirect, the composited preview card's art selection and the cache miss.
//! No network or ffmpeg is reached: the card 404s before compositing, a miss
//! has no provider to refill from, and a sized image is one already on disk.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{get, test_app, TestApp};
use crate::model::{MediaItem, Metadata};

fn demo_episode() -> MediaItem {
    crate::services::demo::demo_data()
        .items
        .into_iter()
        .find(|i| i.episode_title.as_deref() == Some("Islands"))
        .expect("demo episode")
}

fn kept_image(t: &TestApp, name: &str, body: &str) -> std::path::PathBuf {
    let dir = crate::infra::image::images_dir(&t.state.config.data_dir);
    std::fs::create_dir_all(&dir).expect("images folder");
    std::fs::write(dir.join(name), body).expect("kept image");
    dir.join(name)
}

fn art_metadata() -> Metadata {
    serde_json::from_value(json!({
        "tmdbId": 1,
        "genres": [],
        "tmdbUrl": "",
        "backdropUrl": "/api/images/feedfeedfeedfeed.webp",
        "logoUrl": "/api/images/feedfeedfeedfeed.png",
    }))
    .expect("metadata literal")
}

#[tokio::test]
async fn an_episode_card_falls_back_to_the_show_art() {
    let t = test_app();
    let ep = demo_episode();
    let show_id = ep.show_id.clone().expect("episode show id");

    // The demo episode has no metadata at all: nothing to select from.
    let (status, body) = get(
        &t.app,
        &format!("/api/items/{}/card", ep.id),
        Some(&t.token),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("no artwork for card"));

    // With art on the SHOW only, selection succeeds and the request proceeds
    // to compositing, which 404s differently on the missing cache file.
    crate::db::set_show_metadata(&t.state.db, &show_id, &art_metadata())
        .expect("set show metadata");
    let (status, body) = get(
        &t.app,
        &format!("/api/items/{}/card", ep.id),
        Some(&t.token),
    )
    .await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("artwork unavailable"));
}

#[tokio::test]
async fn a_movie_card_ignores_show_art_and_needs_its_own() {
    let t = test_app();
    let movie = crate::api::test_support::demo_item_id("Blade Runner 2049");

    let (status, body) = get(&t.app, &format!("/api/items/{movie}/card"), Some(&t.token)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("no artwork for card"));

    crate::db::set_item_metadata(&t.state.db, &movie, &art_metadata()).expect("set item metadata");
    let (status, body) = get(&t.app, &format!("/api/items/{movie}/card"), Some(&t.token)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("artwork unavailable"));
}

#[tokio::test]
async fn a_cleared_image_nothing_names_stays_missing() {
    let t = test_app();

    let (status, body) = get(&t.app, "/api/images/feedfeedfeedfeed.webp", None).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("image not found"));
}

#[tokio::test]
async fn a_name_longer_than_any_cached_image_is_refused() {
    let t = test_app();
    let name = format!("beside-{}.webp", "a".repeat(200));

    let (status, body) = get(&t.app, &format!("/api/images/{name}"), None).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"], json!("invalid image name"));
}

#[tokio::test]
async fn a_cleared_image_a_show_names_is_asked_of_its_enrichment() {
    let t = test_app();
    let show_id = demo_episode().show_id.expect("episode show id");
    crate::db::set_show_metadata(&t.state.db, &show_id, &art_metadata()).expect("set show metadata");

    let (status, body) = get(&t.app, "/api/images/feedfeedfeedfeed.webp", None).await;

    assert_eq!(status, StatusCode::NOT_FOUND, "no provider key, so nothing to refill from");
    assert_eq!(body["error"], json!("image not found"));
}

#[tokio::test]
async fn a_sized_image_whose_file_went_away_is_served_whole_then_looked_up_again() {
    let t = test_app();
    kept_image(&t, "abcdef.webp", "\"master\"");
    let sized = kept_image(&t, "abcdef.webp.w480.webp", "\"first\"");
    let uri = "/api/images/abcdef.webp?w=480";

    let (_, first) = get(&t.app, uri, Some(&t.token)).await;
    std::fs::remove_file(&sized).expect("rendition removed");
    let (_, whole) = get(&t.app, uri, Some(&t.token)).await;
    kept_image(&t, "abcdef.webp.w480.webp", "\"again\"");
    let (_, again) = get(&t.app, uri, Some(&t.token)).await;

    assert_eq!(
        (first, whole, again),
        (json!("first"), json!("master"), json!("again"))
    );
}
