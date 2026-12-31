//! Integration tests for the per-user playback surface (`src/api/playback.rs`):
//! the live-session heartbeat, watched markers, up-next / next-episode, and the
//! progress edge cases (clamping, empty reads, malformed bodies). Demo items
//! carry no real file, so nothing here touches ffmpeg or the disk.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{demo_item_id, demo_show_id, store_settings, test_app};

mod faults;

#[tokio::test]
async fn ping_upserts_then_stop_ends_the_session() {
    let t = test_app();
    let item = demo_item_id("The Matrix");

    let (status, _) = t.owner().post("/api/playback/ping", json!({ "sessionId": "sess-1", "itemId": item, "positionMs": 1000, "durationMs": 8_160_000 }))
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = t.owner().get("/api/admin/sessions").await;
    assert_eq!(admin["sessions"].as_array().map(Vec::len), Some(1));

    let (status, _) = t
        .owner()
        .post(
            "/api/playback/ping",
            json!({ "sessionId": "sess-1", "itemId": item, "positionMs": 2000, "state": "paused" }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = t
        .owner()
        .post("/api/playback/stop", json!({ "sessionId": "sess-1" }))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = t.owner().get("/api/admin/sessions").await;
    assert_eq!(admin["sessions"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn stop_will_not_end_another_viewers_session() {
    let t = test_app();
    let item = demo_item_id("The Matrix");

    let (status, _) = t
        .owner()
        .post(
            "/api/playback/ping",
            json!({ "sessionId": "sess-owner", "itemId": item, "positionMs": 1000 }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_id, intruder) = t.member("intruder");
    let (status, _) = t
        .signed_in(&intruder)
        .post("/api/playback/stop", json!({ "sessionId": "sess-owner" }))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = t.owner().get("/api/admin/sessions").await;
    assert_eq!(
        admin["sessions"].as_array().map(Vec::len),
        Some(1),
        "someone else ended it"
    );

    let (status, _) = t
        .owner()
        .post("/api/playback/stop", json!({ "sessionId": "sess-owner" }))
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = t.owner().get("/api/admin/sessions").await;
    assert_eq!(admin["sessions"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn a_heartbeat_will_not_take_over_another_viewers_live_row() {
    let t = test_app();
    let item = demo_item_id("The Matrix");
    let (_id, intruder) = t.member("intruder");

    let (status, _) = t
        .owner()
        .post(
            "/api/playback/ping",
            json!({
                "sessionId": "sess-shared",
                "itemId": item,
                "positionMs": 1000,
                "device": "Salon",
            }),
        )
        .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = t
        .signed_in(&intruder)
        .post(
            "/api/playback/ping",
            json!({
                "sessionId": "sess-shared",
                "itemId": item,
                "positionMs": 7_200_000,
                "state": "paused",
                "device": "Bureau",
            }),
        )
        .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = t.owner().get("/api/admin/sessions").await;
    let sessions = admin["sessions"].as_array().expect("sessions array");
    assert_eq!(sessions.len(), 1, "the beat opened a second row");
    assert_eq!(sessions[0]["username"], json!("owner"));
    assert_eq!(sessions[0]["positionMs"], json!(1000));
    assert_eq!(sessions[0]["state"], json!("playing"));
    assert_eq!(sessions[0]["device"], json!("Salon"));
}

#[tokio::test]
async fn two_viewers_each_get_their_own_live_row() {
    let t = test_app();
    let item = demo_item_id("The Matrix");
    let (_id, guest) = t.member("guest");

    for (token, session) in [(&t.token, "sess-owner"), (&guest, "sess-guest")] {
        let (status, _) = t
            .signed_in(token)
            .post(
                "/api/playback/ping",
                json!({ "sessionId": session, "itemId": item, "positionMs": 1000 }),
            )
            .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    }

    let (_, admin) = t.owner().get("/api/admin/sessions").await;
    let sessions = admin["sessions"].as_array().expect("sessions array");
    assert_eq!(sessions.len(), 2);
    let mut names: Vec<&str> = sessions
        .iter()
        .map(|s| s["username"].as_str().expect("username"))
        .collect();
    names.sort_unstable();
    assert_eq!(names, ["guest", "owner"]);
}

#[tokio::test]
async fn progress_clamps_negative_positions_to_zero() {
    let t = test_app();
    let item = demo_item_id("Sintel");
    let (status, _) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": -500, "durationMs": 888_000 }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);

    let (status, entry) = t.owner().get(&format!("/api/progress/{item}")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(entry["positionMs"], json!(0));
}

#[tokio::test]
async fn progress_accepts_a_missing_duration() {
    let t = test_app();
    let item = demo_item_id("Big Buck Bunny");
    let (status, _) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 3000 }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn progress_is_kept_for_a_film_that_does_not_last_a_whole_number_of_milliseconds() {
    let t = test_app();
    let item = demo_item_id("Sintel");

    let (status, _) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 300_000, "durationMs": 888_023.220_000_000_1 }),
        )
        .await;

    assert_eq!(status, StatusCode::OK);
    let (_, entry) = t.owner().get(&format!("/api/progress/{item}")).await;
    assert_eq!(entry["positionMs"], json!(300_000));
    assert_eq!(entry["durationMs"], json!(888_023));
    assert_eq!(entry["resumable"], json!(true));
}

#[tokio::test]
async fn progress_past_the_played_threshold_flags_the_title_watched_and_keeps_the_position() {
    let t = test_app();
    let item = demo_item_id("Sintel");

    let (_, early) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 700_000, "durationMs": 888_000 }),
        )
        .await;
    let (_, late) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 800_000, "durationMs": 888_000 }),
        )
        .await;
    t.state.progress.flush().unwrap();

    assert_eq!(early["watched"], json!(false));
    assert_eq!(late["watched"], json!(true));
    let (_, watched) = t.owner().get("/api/watched").await;
    assert_eq!(watched, json!([item]));
    let (_, entry) = t.owner().get(&format!("/api/progress/{item}")).await;
    assert_eq!(entry["positionMs"], json!(800_000));
    let (_, rail) = t.owner().get("/api/continue").await;
    assert_eq!(rail.as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn progress_into_the_credits_flags_the_title_watched_below_the_threshold() {
    let t = test_app();
    let item = demo_item_id("Sintel");
    crate::db::set_marker(
        &t.state.db,
        &item,
        crate::model::MarkerKind::Credits,
        600_000,
        888_000,
        "video",
    )
    .unwrap();

    let (_, before) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 590_000, "durationMs": 888_000 }),
        )
        .await;
    let (_, inside) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 600_000, "durationMs": 888_000 }),
        )
        .await;

    assert_eq!(before["watched"], json!(false));
    assert_eq!(inside["watched"], json!(true));
}

#[tokio::test]
async fn the_played_threshold_setting_moves_the_line() {
    let t = test_app();
    let item = demo_item_id("Sintel");
    store_settings(&t, &[("playedThreshold", json!("80"))]);

    let (_, body) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 720_000, "durationMs": 888_000 }),
        )
        .await;

    assert_eq!(body["watched"], json!(true));
}

#[tokio::test]
async fn the_resume_threshold_setting_decides_where_a_title_picks_up() {
    let t = test_app();
    let item = demo_item_id("Sintel");
    let path = format!("/api/progress/{item}");
    t.owner()
        .put(
            &path,
            json!({ "positionMs": 100_000, "durationMs": 888_000 }),
        )
        .await;
    t.state.progress.flush().unwrap();

    let (_, by_default) = t.owner().get(&path).await;
    store_settings(&t, &[("resumeThreshold", json!("15"))]);
    let (_, raised) = t.owner().get(&path).await;
    let (_, rail) = t.owner().get("/api/continue").await;

    assert_eq!(by_default["resumable"], json!(true));
    assert_eq!(raised["resumable"], json!(false));
    assert_eq!(raised["positionMs"], json!(100_000));
    assert_eq!(rail, json!([]));
}

#[tokio::test]
async fn progress_rejects_a_body_missing_the_position() {
    let t = test_app();
    let item = demo_item_id("Big Buck Bunny");
    let (status, _) = t
        .owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "durationMs": 100 }),
        )
        .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn progress_read_for_an_unknown_item_is_null() {
    let t = test_app();
    let (status, entry) = t.owner().get("/api/progress/does-not-exist").await;
    assert_eq!(status, StatusCode::OK);
    assert!(entry.is_null());
}

#[tokio::test]
async fn watched_marker_add_list_and_clear() {
    let t = test_app();
    let item = demo_item_id("The Matrix");

    let (status, _) = t.owner().put(&format!("/api/watched/{item}"), None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, list) = t.owner().get("/api/watched").await;
    assert_eq!(list, json!([item]));

    let (status, _) = t.owner().delete(&format!("/api/watched/{item}")).await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, list) = t.owner().get("/api/watched").await;
    assert_eq!(list.as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn marking_watched_clears_the_resume_position() {
    let t = test_app();
    let item = demo_item_id("Dune Part Two");

    t.owner()
        .put(
            &format!("/api/progress/{item}"),
            json!({ "positionMs": 500_000, "durationMs": 9_960_000 }),
        )
        .await;
    let (status, _) = t.owner().put(&format!("/api/watched/{item}"), None).await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, entry) = t.owner().get(&format!("/api/progress/{item}")).await;
    assert!(
        entry.is_null(),
        "resume position should be gone after watched"
    );
}

#[tokio::test]
async fn up_next_points_at_the_first_episode_of_a_fresh_show() {
    let t = test_app();
    let show = demo_show_id("Planet Earth II");

    let (status, up) = t.owner().get(&format!("/api/shows/{show}/up-next")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(up["item"]["episodeTitle"], json!("Islands"));
    assert_eq!(up["resume"], json!(false));

    let (status, up) = t.owner().get("/api/shows/ghost/up-next").await;
    assert_eq!(status, StatusCode::OK);
    assert!(up.is_null());
}

#[tokio::test]
async fn next_episode_walks_the_sequence_then_ends() {
    let t = test_app();
    let ep1 = demo_item_id("Islands"); // Planet Earth II S1E1
    let ep2 = demo_item_id("Mountains"); // S1E2 (last)

    let (status, next) = t.owner().get(&format!("/api/items/{ep1}/next")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(next["id"], json!(ep2));

    let (status, next) = t.owner().get(&format!("/api/items/{ep2}/next")).await;
    assert_eq!(status, StatusCode::OK);
    assert!(next.is_null());

    let movie = demo_item_id("The Matrix");
    let (_, next) = t.owner().get(&format!("/api/items/{movie}/next")).await;
    assert!(next.is_null());
}

#[tokio::test]
async fn following_lists_the_upcoming_episodes() {
    let t = test_app();
    let ep1 = demo_item_id("Islands"); // Planet Earth II S1E1
    let ep2 = demo_item_id("Mountains"); // S1E2 (last)

    let (status, list) = t.owner().get(&format!("/api/items/{ep1}/following")).await;
    assert_eq!(status, StatusCode::OK);
    let ids: Vec<&str> = list
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, vec![ep2.as_str()]);

    let (_, list) = t.owner().get(&format!("/api/items/{ep2}/following")).await;
    assert_eq!(list.as_array().unwrap().len(), 0);
    let movie = demo_item_id("The Matrix");
    let (_, list) = t
        .owner()
        .get(&format!("/api/items/{movie}/following"))
        .await;
    assert_eq!(list.as_array().unwrap().len(), 0);
}
