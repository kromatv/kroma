//! Integration tests for the artwork endpoints (`images.rs`): the poster
//! redirect, the composited preview card's art selection and the cache miss.
//! No network is reached: the card 404s before compositing, a miss has no
//! provider to refill from, and a sized image is one already on disk.

use std::sync::Mutex;

use axum::http::{StatusCode, header};
use serde_json::json;

use crate::api::test_support::{TestApp, fetch, test_app};
use crate::model::{MediaItem, Metadata};

mod logos;

fn demo_episode() -> MediaItem {
    crate::services::demo::demo_data()
        .items
        .into_iter()
        .find(|i| i.episode_title.as_deref() == Some("Islands"))
        .expect("demo episode")
}

fn kept_image(t: &TestApp, name: &str, body: impl AsRef<[u8]>) -> std::path::PathBuf {
    let dir = crate::infra::image::images_dir(&t.state.config.data_dir);
    std::fs::create_dir_all(&dir).expect("images folder");
    std::fs::write(dir.join(name), body).expect("kept image");
    dir.join(name)
}

fn png(width: u32, height: u32) -> Vec<u8> {
    let mut pixmap = tiny_skia::Pixmap::new(width, height).expect("pixmap");
    pixmap.fill(tiny_skia::Color::from_rgba8(40, 90, 160, 255));
    pixmap.encode_png().expect("png")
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

    let (status, body) = t.owner().get(&format!("/api/items/{}/card", ep.id)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("no artwork for card"));

    crate::db::set_show_metadata(&t.state.db, &show_id, &art_metadata())
        .expect("set show metadata");
    let (status, body) = t.owner().get(&format!("/api/items/{}/card", ep.id)).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("artwork unavailable"));
}

#[tokio::test]
async fn a_movie_card_ignores_show_art_and_needs_its_own() {
    let t = test_app();
    let movie = crate::api::test_support::demo_item_id("Blade Runner 2049");

    let (status, body) = t.owner().get(&format!("/api/items/{movie}/card")).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("no artwork for card"));

    crate::db::set_item_metadata(&t.state.db, &movie, &art_metadata()).expect("set item metadata");
    let (status, body) = t.owner().get(&format!("/api/items/{movie}/card")).await;
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("artwork unavailable"));
}

#[tokio::test]
async fn a_card_is_drawn_at_the_size_its_television_asks_for() {
    let t = test_app();
    let movie = crate::api::test_support::demo_item_id("Blade Runner 2049");
    crate::db::set_item_metadata(&t.state.db, &movie, &art_metadata()).expect("set item metadata");
    kept_image(&t, "feedfeedfeedfeed.webp", "master");
    kept_image(&t, "feedfeedfeedfeed.png", "logo");
    kept_image(&t, "feedfeedfeedfeed.webp.card.png", png(640, 360));
    kept_image(&t, "feedfeedfeedfeed.webp.card2x.png", png(1280, 720));
    kept_image(&t, "feedfeedfeedfeed.png.logo.png", png(300, 60));
    let card = |query: &str| format!("/api/items/{movie}/card{query}");
    let token = Some(t.token.as_str());

    let (status, headers, tile) = fetch(&t.app, &card(""), token, &[]).await;
    let (_, _, widest_tile) = fetch(&t.app, &card("?w=640"), token, &[]).await;
    let (_, _, badged) = fetch(&t.app, &card("?label=Film"), token, &[]).await;
    let (_, _, shelf) = fetch(&t.app, &card("?w=641"), token, &[]).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_TYPE], "image/jpeg");
    assert_eq!(tile, widest_tile);
    assert_ne!(tile, badged);
    assert!(shelf.len() > tile.len());
}

#[tokio::test]
async fn a_cleared_image_nothing_names_stays_missing() {
    let t = test_app();

    let (status, body) = t
        .signed_out()
        .get("/api/images/feedfeedfeedfeed.webp")
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("image not found"));
}

#[tokio::test]
async fn an_image_that_is_not_on_disk_is_no_error_of_the_server() {
    let t = test_app();
    let log = tempfile::NamedTempFile::new().unwrap();
    let errors = tracing_subscriber::fmt()
        .with_max_level(tracing::Level::ERROR)
        .with_writer(Mutex::new(log.reopen().unwrap()))
        .finish();
    let listening = tracing::subscriber::set_default(errors);

    let (status, _) = t
        .signed_out()
        .get("/api/images/feedfeedfeedfeed.webp")
        .await;

    drop(listening);
    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(std::fs::read_to_string(log.path()).unwrap(), "");
}

#[tokio::test]
async fn a_name_longer_than_any_cached_image_is_refused() {
    let t = test_app();
    let name = format!("beside-{}.webp", "a".repeat(200));

    let (status, body) = t.signed_out().get(&format!("/api/images/{name}")).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"], json!("invalid image name"));
}

#[tokio::test]
async fn a_cleared_image_a_show_names_is_asked_of_its_enrichment() {
    let t = test_app();
    let show_id = demo_episode().show_id.expect("episode show id");
    crate::db::set_show_metadata(&t.state.db, &show_id, &art_metadata())
        .expect("set show metadata");

    let (status, body) = t
        .signed_out()
        .get("/api/images/feedfeedfeedfeed.webp")
        .await;

    assert_eq!(
        status,
        StatusCode::NOT_FOUND,
        "no provider key, so nothing to refill from"
    );
    assert_eq!(body["error"], json!("image not found"));
}

#[tokio::test]
async fn a_sized_image_whose_file_went_away_is_served_whole_then_looked_up_again() {
    let t = test_app();
    kept_image(&t, "abcdef.webp", "\"master\"");
    let sized = kept_image(&t, "abcdef.webp.w480.webp", "\"first\"");
    let uri = "/api/images/abcdef.webp?w=480";

    let (_, first) = t.owner().get(uri).await;
    std::fs::remove_file(&sized).expect("rendition removed");
    crate::infra::image::drop_copies(&t.state.config.data_dir);
    let (_, whole) = t.owner().get(uri).await;
    kept_image(&t, "abcdef.webp.w480.webp", "\"again\"");
    let (_, again) = t.owner().get(uri).await;

    assert_eq!(
        (first, whole, again),
        (json!("first"), json!("master"), json!("again"))
    );
}

#[tokio::test]
async fn a_samsung_tile_is_cut_as_a_jpeg_from_its_kept_master() {
    let t = test_app();
    kept_image(&t, "feed.webp", png(640, 360));
    let kept_type = async |name: &str| {
        let uri = format!("/api/images/{name}");
        let (status, headers, _) = fetch(&t.app, &uri, None, &[]).await;
        (
            status,
            headers[header::CONTENT_TYPE].to_str().unwrap().to_string(),
        )
    };

    let cut = kept_type("feed.webp.jpg").await;
    let again = kept_type("feed.webp.jpg").await;
    let without_a_master = kept_type("none.webp.jpg").await;

    assert_eq!(cut, (StatusCode::OK, "image/jpeg".to_string()));
    assert_eq!(again, cut);
    assert_eq!(without_a_master.0, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_logo_is_sent_as_the_png_it_is() {
    let t = test_app();
    kept_image(&t, "logo.png", png(30, 6));

    let (status, headers, _) = fetch(&t.app, "/api/images/logo.png", None, &[]).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_TYPE], "image/png");
}

const W500_WEBP: &[u8] = b"RIFF\xfa\x02\0\0WEBPVP8 \xee\x02\0\0PT\0\x9d\x01\x2a\xf4\x01\xee\x02";

async fn kept_for(t: &TestApp, uri: &str) -> (StatusCode, String, serde_json::Value) {
    let (status, headers, body) = t.signed_out().get_with(uri, &[]).await;
    let kept = headers[header::CACHE_CONTROL].to_str().expect("ascii");
    (status, kept.to_string(), body)
}

#[tokio::test]
async fn a_width_not_cut_yet_is_answered_by_the_master_that_no_cache_keeps() {
    let t = test_app();
    let master = kept_image(&t, "fedcba.webp", "");
    std::fs::write(master, W500_WEBP).expect("a master 500 wide");
    kept_image(&t, "fedcba.webp.w480.webp", "\"cut\"");

    let unmade = kept_for(&t, "/api/images/fedcba.webp?w=240").await;
    let made = kept_for(&t, "/api/images/fedcba.webp?w=480").await;

    assert_eq!(
        unmade,
        (
            StatusCode::OK,
            "no-store".to_string(),
            serde_json::Value::Null
        )
    );
    assert_eq!(
        made,
        (
            StatusCode::OK,
            "public, max-age=31536000, immutable".to_string(),
            json!("cut")
        )
    );
}

#[tokio::test]
async fn a_rendition_on_disk_at_a_start_is_sent_once_its_master_is_gone() {
    let t = test_app();
    kept_image(&t, "c0ffee.webp.w320.jpg", "\"listed\"");
    crate::infra::image::hold_cut_renditions(t.state.config.data_dir.clone())
        .await
        .expect("the folder was read");

    let (status, kept, body) = kept_for(&t, "/api/images/c0ffee.webp?w=300").await;

    assert_eq!(
        (status, kept.as_str(), body),
        (
            StatusCode::OK,
            "public, max-age=31536000, immutable",
            json!("listed")
        )
    );
}

#[tokio::test]
async fn a_master_is_sent_as_stored_when_no_width_is_asked() {
    let t = test_app();
    kept_image(&t, "beef.webp", "\"whole\"");

    let (status, kept, body) = kept_for(&t, "/api/images/beef.webp").await;

    assert_eq!(
        (status, kept.as_str(), body),
        (
            StatusCode::OK,
            "public, max-age=31536000, immutable",
            json!("whole")
        )
    );
}

#[tokio::test]
async fn a_master_no_wider_than_the_ask_answers_it_every_time() {
    let t = test_app();
    let master = kept_image(&t, "decade.webp", "");
    std::fs::write(master, W500_WEBP).expect("a master 500 wide");

    let first = kept_for(&t, "/api/images/decade.webp?w=780").await;
    let again = kept_for(&t, "/api/images/decade.webp?w=780").await;

    let kept = "public, max-age=31536000, immutable".to_string();
    assert_eq!(again, first);
    assert_eq!(first, (StatusCode::OK, kept, serde_json::Value::Null));
}

#[tokio::test]
async fn a_width_nothing_cut_is_answered_by_the_master_once_the_renditions_are_held() {
    let t = test_app();
    let master = kept_image(&t, "facade.webp", "");
    std::fs::write(master, W500_WEBP).expect("a master 500 wide");
    crate::infra::image::hold_cut_renditions(t.state.config.data_dir.clone())
        .await
        .expect("the folder was read");

    let narrower = kept_for(&t, "/api/images/facade.webp?w=240").await;
    let wider = kept_for(&t, "/api/images/facade.webp?w=780").await;

    let kept = "public, max-age=31536000, immutable".to_string();
    let not_kept = "no-store".to_string();
    assert_eq!(
        narrower,
        (StatusCode::OK, not_kept, serde_json::Value::Null)
    );
    assert_eq!(wider, (StatusCode::OK, kept, serde_json::Value::Null));
}

#[tokio::test]
async fn a_picture_put_beside_the_others_is_answered_without_its_own_file() {
    let t = test_app();
    kept_image(&t, "facade.webp", "master");
    let cut = kept_image(&t, "facade.webp.w240.jpg", "cut");
    kept_for(&t, "/api/images/facade.webp?w=240").await;
    std::fs::remove_file(cut).expect("the rendition was there");

    let (status, _, _) = kept_for(&t, "/api/images/facade.webp?w=240").await;

    assert_eq!(status, StatusCode::OK);
}
