use std::time::Duration;

use serde_json::json;

use crate::api::test_support::{demo_item_id, seed_playable_item, test_app, TestApp, FILM};
use crate::model::Metadata;

pub(super) fn runs(job: &str) -> usize {
    kroma_perf::profiler()
        .export(kroma_perf::Window::Hour, json!({}))
        .matches(job)
        .count()
}

async fn opening_starts(t: &TestApp, item: &str, job: &str) -> bool {
    for _ in 0..200 {
        t.owner().get(&format!("/api/items/{item}")).await;
        tokio::time::sleep(Duration::from_millis(10)).await;
        if runs(job) > 0 {
            return true;
        }
    }
    false
}

#[tokio::test]
async fn opening_a_title_reads_what_its_player_asks_for() {
    let _serial = crate::api::it_performance::SERIAL.lock().await;
    let t = test_app();
    let item = seed_playable_item(&t.state, "Ahead", FILM);

    assert!(opening_starts(&t, &item, "player.ahead").await);
}

#[tokio::test]
async fn opening_a_title_reads_the_pictures_its_page_names() {
    let _serial = crate::api::it_performance::SERIAL.lock().await;
    let t = test_app();
    let item = demo_item_id("Blade Runner 2049");
    let art: Metadata = serde_json::from_value(json!({
        "tmdbId": 1,
        "genres": [],
        "tmdbUrl": "",
        "posterUrl": "/api/images/feedfeedfeedfeed.webp",
    }))
    .expect("metadata literal");
    crate::db::set_item_metadata(&t.state.db, &item, &art).expect("set item metadata");

    assert!(opening_starts(&t, &item, "pictures.ahead").await);
}
