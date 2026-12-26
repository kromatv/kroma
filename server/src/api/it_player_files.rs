use std::time::Duration;

use crate::api::test_support::{seed_playable_item, test_app, FILM};

fn reads() -> usize {
    kroma_perf::profiler()
        .export(kroma_perf::Window::Hour, serde_json::json!({}))
        .matches("player.ahead")
        .count()
}

#[tokio::test]
async fn opening_a_title_reads_what_its_player_asks_for() {
    let _serial = crate::api::it_performance::SERIAL.lock().await;
    let t = test_app();
    let item = seed_playable_item(&t.state, "Ahead", FILM);

    let mut read = false;
    for _ in 0..200 {
        t.owner().get(&format!("/api/items/{item}")).await;
        tokio::time::sleep(Duration::from_millis(10)).await;
        read = reads() > 0;
        if read {
            break;
        }
    }

    assert!(read);
}
