//! Integration tests for provider artwork served by this server
//! (`remote_art.rs`): the rewrite of an API answer and the signed image route.
//! No network is reached: the one image asked for is already on disk.

use std::time::Duration;

use axum::http::{header, StatusCode};

use crate::api::it_player_files::runs;
use crate::api::test_support::{raw, test_app, test_app_reading_provider_art, TestApp};
use crate::model::{Audience, NotificationEvent, NotificationSpec};
use crate::services::remote_art;

const POSTER: &str = "https://image.tmdb.org/t/p/w342/aBc123.jpg";

fn kept(t: &TestApp, name: &str, bytes: &[u8]) {
    let dir = crate::infra::image::images_dir(&t.state.config.data_dir).join("tmdb");
    std::fs::create_dir_all(&dir).expect("art folder");
    std::fs::write(dir.join(name), bytes).expect("kept image");
}

fn notified_with_the_poster(t: &TestApp) {
    let spec = NotificationSpec::new(
        NotificationEvent::RequestAvailable,
        "notifications.request.available.title",
        "notifications.request.available.body",
    )
    .param("title", "Dune")
    .image(Some(POSTER.to_string()));
    crate::services::notify::emit(&t.state, &Audience::user(&t.user_id), &spec);
}

async fn asking_fetches_the_pictures(t: &TestApp) -> bool {
    kept(t, "w342-aBc123.jpg", b"the poster");
    notified_with_the_poster(t);
    for _ in 0..50 {
        t.owner().get("/api/notifications").await;
        tokio::time::sleep(Duration::from_millis(10)).await;
        if runs("pictures.fetched") > 0 {
            return true;
        }
    }
    false
}

#[tokio::test]
async fn the_provider_pictures_of_an_answer_are_fetched_behind_it_unless_its_use_is_off() {
    let _serial = crate::api::it_performance::SERIAL.lock().await;
    let (off, on) = (test_app(), test_app_reading_provider_art());

    let without = asking_fetches_the_pictures(&off).await;
    let with = asking_fetches_the_pictures(&on).await;

    assert!(!without && with);
}

#[tokio::test]
async fn an_answer_names_a_provider_poster_by_this_servers_path_for_it() {
    let t = test_app();
    notified_with_the_poster(&t);

    let (status, inbox) = t.owner().get("/api/notifications").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        inbox["notifications"][0]["imageUrl"].as_str(),
        remote_art::served(&t.state.media_ticket_key, POSTER).as_deref()
    );
    assert!(!inbox.to_string().contains("image.tmdb.org"));
}

#[tokio::test]
async fn a_signed_path_answers_with_the_image_under_a_policy_that_runs_nothing() {
    let t = test_app();
    kept(&t, "w342-aBc123.jpg", b"the poster");
    let path = remote_art::served(&t.state.media_ticket_key, POSTER).unwrap();

    let (status, headers, _) = raw(&t.app, "GET", &format!("{path}?w=320"), None, None, &[]).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_TYPE], "image/jpeg");
    assert_eq!(
        headers[header::CACHE_CONTROL],
        "public, max-age=31536000, immutable"
    );
    assert_eq!(
        headers[header::CONTENT_SECURITY_POLICY],
        "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    );
}

#[tokio::test]
async fn a_path_this_server_did_not_sign_is_refused_before_anything_is_fetched() {
    let t = test_app();
    kept(&t, "w342-aBc123.jpg", b"the poster");

    let (forged, _) = t
        .signed_out()
        .get("/api/images/tmdb/0000000000000000/w342/aBc123.jpg")
        .await;
    let (misnamed, _) = t
        .signed_out()
        .get("/api/images/tmdb/0000000000000000/w342/aBc123.exe")
        .await;

    assert_eq!(forged, StatusCode::FORBIDDEN);
    assert_eq!(misnamed, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_provider_address_asked_for_in_a_search_comes_back_as_text() {
    let t = test_app();
    let asked = "https://image.tmdb.org/t/p/original/aBc123.jpg";

    let (status, body) = t
        .owner()
        .get("/api/search?q=https%3A%2F%2Fimage.tmdb.org%2Ft%2Fp%2Foriginal%2FaBc123.jpg")
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["query"], asked);
    assert!(!body.to_string().contains("/api/images/tmdb/"));
}

#[tokio::test]
async fn a_provider_address_asked_for_as_a_name_comes_back_as_text() {
    let t = test_app();

    let (status, body) = t
        .owner()
        .get("/api/people/details?name=https%3A%2F%2Fimage.tmdb.org%2Ft%2Fp%2Fw342%2FaBc123.jpg")
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["name"], POSTER);
}
