use axum::http::StatusCode;

use super::{location, master};
use crate::api::test_support::{demo_item_id, test_app};

#[tokio::test]
async fn a_player_that_asks_for_a_louder_film_is_sent_to_it() {
    let t = test_app();
    let id = demo_item_id("Blade Runner 2049");
    let asked = |mode| master(&id, mode, "louder=1&video=hevc,h264&copy=truehd");

    let (status, kept) = location(&t, &asked("copy")).await;
    let (_, converted) = location(&t, &asked("aac")).await;

    assert_eq!(status, StatusCode::TEMPORARY_REDIRECT);
    assert!(kept.contains("/hls/aac-boost/"), "{kept}");
    assert_eq!(converted, kept);
}
