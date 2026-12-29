use axum::http::StatusCode;
use kroma_testing::TempDir;
use serde_json::Value;

use crate::api::test_support::{
    TestApp, media_ticket_for, seed_playable_item, test_app, ticketed,
};
use crate::model::flags::{Audience, Flag};
use crate::services::flags;

fn blu_ray(t: &TestApp) -> String {
    let dir = kroma_testing::temp_dir("it-blu-ray");
    seed_playable_item(&t.state, "Heat", &read(&dir))
}

fn read(dir: &TempDir) -> Vec<u8> {
    std::fs::read(kroma_testing::blu_ray(dir.path())).expect("read the film")
}

async fn stretch(t: &TestApp, film: &str, asked: &str) -> (StatusCode, Value) {
    let ticket = media_ticket_for(&t.state, &t.token);
    let uri = ticketed(&format!("/api/items/{film}/subtitles/{asked}"), &ticket);
    let (status, body) = t.signed_out().text("GET", &uri, None).await;
    (status, serde_json::from_str(&body).unwrap_or_default())
}

#[tokio::test]
async fn the_subtitles_of_a_blu_ray_are_given_as_pictures_to_who_has_kv1() {
    let t = test_app();
    flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);
    let film = blu_ray(&t);

    let (status, said) = stretch(&t, &film, "0/pictures/60/1").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(said["shown"][1]["from"], 65_000);
    assert_eq!(said["shown"][1]["pictures"][0]["x"], 956);
}

#[tokio::test]
async fn nobody_is_given_pictures_while_kv1_is_off() {
    let t = test_app();
    let film = blu_ray(&t);

    let (status, _) = stretch(&t, &film, "0/pictures/60/0").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_stretch_or_a_track_the_film_has_not_is_refused() {
    let t = test_app();
    flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);
    let film = blu_ray(&t);

    let (before, _) = stretch(&t, &film, "0/pictures/60/-1").await;
    let (no_track, _) = stretch(&t, &film, "4/pictures/60/0").await;

    assert_eq!(before, StatusCode::BAD_REQUEST);
    assert_eq!(no_track, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_film_that_ends_in_the_middle_of_a_picture_could_not_be_read() {
    let t = test_app();
    flags::choose(&t.state, Flag::Kv1, &Audience::Everyone);
    let whole = read(&kroma_testing::temp_dir("it-blu-ray-cut"));
    let last = whole.windows(3).rposition(|kind| kind == [0x16, 0, 19]).expect("the last picture");
    let film = seed_playable_item(&t.state, "Heat", &whole[..last + 8]);

    let (status, _) = stretch(&t, &film, "0/pictures/60/1").await;

    assert_eq!(status, StatusCode::INTERNAL_SERVER_ERROR);
}
