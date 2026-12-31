//! Integration tests for a title's logo redrawn for the page it stands on
//! (`images.rs`, `?on=`), and in the preview card a television shows.

use std::collections::HashSet;
use std::path::Path;

use axum::http::{header, HeaderMap, StatusCode};
use tiny_skia::{Color, ColorU8, Paint, Pixmap, Rect, Transform};

use super::{art_metadata, kept_image};
use crate::api::test_support::{demo_item_id, fetch, test_app, TestApp};
use crate::db::art_beside::{self, Picture, LOGO};
use crate::db::metadata_core::ITEM;
use crate::infra::image::{PUBLIC_PREFIX, beside_name};

fn logo(shade: u8) -> Vec<u8> {
    let mut drawn = Pixmap::new(300, 60).expect("a picture");
    let mut paint = Paint::default();
    paint.set_color(Color::from_rgba8(shade, shade, shade, 255));
    let words = Rect::from_xywh(20.0, 10.0, 260.0, 40.0).expect("a rectangle");
    drawn.fill_rect(words, &paint, Transform::identity(), None);
    drawn.encode_png().expect("a png")
}

fn middle_of(png: &[u8]) -> ColorU8 {
    let drawn = Pixmap::decode_png(png).expect("a picture");
    drawn.pixel(150, 30).expect("a pixel").demultiply()
}

async fn asked(t: &TestApp, uri: &str) -> (StatusCode, HeaderMap, axum::body::Bytes) {
    fetch(&t.app, uri, None, &[]).await
}

fn kept_beside(t: &TestApp, picture: &Path) -> String {
    let name = beside_name(picture).expect("a name");
    let row = Picture {
        subject_kind: ITEM,
        subject_id: demo_item_id("Blade Runner 2049"),
        library: "lib".into(),
        role: LOGO,
        path: picture.to_string_lossy().into_owned(),
        url: format!("{PUBLIC_PREFIX}{name}"),
    };
    let url = row.url.clone();
    art_beside::replace(&t.state.db, &[row], &HashSet::default()).expect("index the picture");
    url
}

#[tokio::test]
async fn a_black_logo_is_sent_white_to_a_dark_page_and_kept_for_good() {
    let t = test_app();
    kept_image(&t, "black.png", logo(0));

    let (status, headers, sent) = asked(&t, "/api/images/black.png?on=dark&w=640").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_TYPE], "image/png");
    assert!(headers[header::CACHE_CONTROL].to_str().expect("ascii").contains("immutable"));
    assert_eq!(middle_of(&sent), ColorU8::from_rgba(255, 255, 255, 255));
}

#[tokio::test]
async fn a_logo_that_shows_is_sent_as_it_is() {
    let t = test_app();
    kept_image(&t, "black.png", logo(0));
    kept_image(&t, "white.png", logo(255));

    let (_, _, on_light) = asked(&t, "/api/images/black.png?on=light").await;
    let (_, _, on_dark) = asked(&t, "/api/images/white.png?on=dark").await;
    let (_, _, anywhere) = asked(&t, "/api/images/black.png").await;

    assert_eq!(on_light, logo(0));
    assert_eq!(on_dark, logo(255));
    assert_eq!(anywhere, logo(0));
}

#[tokio::test]
async fn a_logo_that_is_not_there_stays_missing() {
    let t = test_app();

    let (status, _, _) = asked(&t, "/api/images/gone.png?on=dark").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_logo_is_sent_to_the_next_device_without_being_drawn_again() {
    let t = test_app();
    let master = kept_image(&t, "black.png", logo(0));
    let (_, _, first) = asked(&t, "/api/images/black.png?on=dark").await;
    std::fs::remove_file(master).expect("the logo goes");

    let (status, _, again) = asked(&t, "/api/images/black.png?on=dark").await;

    assert_eq!((status, again), (StatusCode::OK, first));
}

#[tokio::test]
async fn a_logo_put_back_by_the_ask_itself_is_drawn_for_the_page_too() {
    let t = test_app();
    let picture = t.state.config.data_dir.join("Heat-logo.png");
    std::fs::write(&picture, logo(0)).expect("a logo beside the film");
    let url = kept_beside(&t, &picture);

    let (status, _, sent) = asked(&t, &format!("{url}?on=dark")).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(middle_of(&sent), ColorU8::from_rgba(255, 255, 255, 255));
}

#[tokio::test]
async fn a_television_card_draws_a_black_logo_as_it_draws_a_white_one() {
    let t = test_app();
    let movie = demo_item_id("Blade Runner 2049");
    crate::db::set_item_metadata(&t.state.db, &movie, &art_metadata()).expect("metadata");
    let mut night = Pixmap::new(640, 360).expect("a picture");
    night.fill(Color::from_rgba8(10, 10, 14, 255));
    kept_image(&t, "feedfeedfeedfeed.webp", "master");
    kept_image(&t, "feedfeedfeedfeed.png", "logo");
    kept_image(&t, "feedfeedfeedfeed.webp.card.png", night.encode_png().expect("a png"));
    let uri = format!("/api/items/{movie}/card");
    let mut cards = Vec::new();

    for shade in [255, 0] {
        kept_image(&t, "feedfeedfeedfeed.png.logo.png", logo(shade));
        cards.push(fetch(&t.app, &uri, Some(&t.token), &[]).await.2);
    }

    assert_eq!(cards[0], cards[1]);
}
