//! Integration tests for the per-user playback surface (`src/api/playback.rs`):
//! the live-session heartbeat, watched markers, up-next / next-episode, and the
//! progress edge cases (clamping, empty reads, malformed bodies). Demo items
//! carry no real file, so nothing here touches ffmpeg or the disk.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{demo_item_id, demo_show_id, get, seed_session, send, test_app};
use crate::model::Permission;

#[tokio::test]
async fn ping_upserts_then_stop_ends_the_session() {
    let t = test_app();
    let item = demo_item_id("The Matrix");

    // First beat: creates the live session (item snapshot built from the DB).
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-1", "itemId": item, "positionMs": 1000, "durationMs": 8_160_000 })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
    assert_eq!(admin["sessions"].as_array().map(Vec::len), Some(1));

    // Second beat on the same session takes the update path.
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(
            json!({ "sessionId": "sess-1", "itemId": item, "positionMs": 2000, "state": "paused" }),
        ),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/stop",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-1" })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
    assert_eq!(admin["sessions"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn stop_will_not_end_another_viewers_session() {
    let t = test_app();
    let item = demo_item_id("The Matrix");

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-owner", "itemId": item, "positionMs": 1000 })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    // A different account names that session id. It answers 204 either way - the
    // endpoint must not double as a way to discover which sessions exist - but
    // the session has to survive.
    let (_id, intruder) = seed_session(
        &t.state,
        "intruder@test.dev",
        "intruder",
        &[Permission::Playback],
    );
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/stop",
        Some(&intruder),
        Some(json!({ "sessionId": "sess-owner" })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
    assert_eq!(
        admin["sessions"].as_array().map(Vec::len),
        Some(1),
        "someone else ended it"
    );

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/stop",
        Some(&t.token),
        Some(json!({ "sessionId": "sess-owner" })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
    assert_eq!(admin["sessions"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn a_heartbeat_will_not_take_over_another_viewers_live_row() {
    let t = test_app();
    let item = demo_item_id("The Matrix");
    let (_id, intruder) = seed_session(
        &t.state,
        "intruder@test.dev",
        "intruder",
        &[Permission::Playback],
    );

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&t.token),
        Some(json!({
            "sessionId": "sess-shared",
            "itemId": item,
            "positionMs": 1000,
            "device": "Salon",
        })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/playback/ping",
        Some(&intruder),
        Some(json!({
            "sessionId": "sess-shared",
            "itemId": item,
            "positionMs": 7_200_000,
            "state": "paused",
            "device": "Bureau",
        })),
    )
    .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, admin) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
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
    let (_id, guest) = seed_session(&t.state, "guest@test.dev", "guest", &[Permission::Playback]);

    for (token, session) in [(&t.token, "sess-owner"), (&guest, "sess-guest")] {
        let (status, _) = send(
            &t.app,
            "POST",
            "/api/playback/ping",
            Some(token),
            Some(json!({ "sessionId": session, "itemId": item, "positionMs": 1000 })),
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    }

    let (_, admin) = get(&t.app, "/api/admin/sessions", Some(&t.token)).await;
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
    let (status, _) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": -500, "durationMs": 888_000 })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (status, entry) = get(&t.app, &format!("/api/progress/{item}"), Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(entry["positionMs"], json!(0));
}

#[tokio::test]
async fn progress_accepts_a_missing_duration() {
    let t = test_app();
    let item = demo_item_id("Big Buck Bunny");
    // `durationMs` is optional; a body without it still saves.
    let (status, _) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": 3000 })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn progress_past_the_played_threshold_flags_the_title_watched_and_keeps_the_position() {
    let t = test_app();
    let item = demo_item_id("Sintel");

    let (_, early) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": 700_000, "durationMs": 888_000 })),
    )
    .await;
    let (_, late) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": 800_000, "durationMs": 888_000 })),
    )
    .await;
    t.state.progress.flush().unwrap();

    assert_eq!(early["watched"], json!(false));
    assert_eq!(late["watched"], json!(true));
    let (_, watched) = get(&t.app, "/api/watched", Some(&t.token)).await;
    assert_eq!(watched, json!([item]));
    let (_, entry) = get(&t.app, &format!("/api/progress/{item}"), Some(&t.token)).await;
    assert_eq!(entry["positionMs"], json!(800_000));
    let (_, rail) = get(&t.app, "/api/continue", Some(&t.token)).await;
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

    let (_, before) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": 590_000, "durationMs": 888_000 })),
    )
    .await;
    let (_, inside) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": 600_000, "durationMs": 888_000 })),
    )
    .await;

    assert_eq!(before["watched"], json!(false));
    assert_eq!(inside["watched"], json!(true));
}

#[tokio::test]
async fn the_played_threshold_setting_moves_the_line() {
    let t = test_app();
    let item = demo_item_id("Sintel");
    t.state.settings.set_patch(
        &t.state.db,
        [("playedThreshold".to_string(), json!("80"))].into(),
    );

    let (_, body) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": 720_000, "durationMs": 888_000 })),
    )
    .await;

    assert_eq!(body["watched"], json!(true));
}

#[tokio::test]
async fn the_resume_threshold_setting_decides_where_a_title_picks_up() {
    let t = test_app();
    let item = demo_item_id("Sintel");
    let path = format!("/api/progress/{item}");
    send(
        &t.app,
        "PUT",
        &path,
        Some(&t.token),
        Some(json!({ "positionMs": 100_000, "durationMs": 888_000 })),
    )
    .await;
    t.state.progress.flush().unwrap();

    let (_, by_default) = get(&t.app, &path, Some(&t.token)).await;
    t.state.settings.set_patch(
        &t.state.db,
        [("resumeThreshold".to_string(), json!("15"))].into(),
    );
    let (_, raised) = get(&t.app, &path, Some(&t.token)).await;
    let (_, rail) = get(&t.app, "/api/continue", Some(&t.token)).await;

    assert_eq!(by_default["resumable"], json!(true));
    assert_eq!(raised["resumable"], json!(false));
    assert_eq!(raised["positionMs"], json!(100_000));
    assert_eq!(rail, json!([]));
}

#[tokio::test]
async fn progress_rejects_a_body_missing_the_position() {
    let t = test_app();
    let item = demo_item_id("Big Buck Bunny");
    let (status, _) = send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "durationMs": 100 })),
    )
    .await;
    assert_eq!(status, StatusCode::UNPROCESSABLE_ENTITY);
}

#[tokio::test]
async fn progress_read_for_an_unknown_item_is_null() {
    let t = test_app();
    let (status, entry) = get(&t.app, "/api/progress/does-not-exist", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(entry.is_null());
}

#[tokio::test]
async fn watched_marker_add_list_and_clear() {
    let t = test_app();
    let item = demo_item_id("The Matrix");

    let (status, _) = send(
        &t.app,
        "PUT",
        &format!("/api/watched/{item}"),
        Some(&t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, list) = get(&t.app, "/api/watched", Some(&t.token)).await;
    assert_eq!(list, json!([item]));

    let (status, _) = send(
        &t.app,
        "DELETE",
        &format!("/api/watched/{item}"),
        Some(&t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, list) = get(&t.app, "/api/watched", Some(&t.token)).await;
    assert_eq!(list.as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn marking_watched_clears_the_resume_position() {
    let t = test_app();
    let item = demo_item_id("Dune Part Two");

    send(
        &t.app,
        "PUT",
        &format!("/api/progress/{item}"),
        Some(&t.token),
        Some(json!({ "positionMs": 500_000, "durationMs": 9_960_000 })),
    )
    .await;
    let (status, _) = send(
        &t.app,
        "PUT",
        &format!("/api/watched/{item}"),
        Some(&t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    // Watched drops it from Continue watching (resume position cleared).
    let (_, entry) = get(&t.app, &format!("/api/progress/{item}"), Some(&t.token)).await;
    assert!(
        entry.is_null(),
        "resume position should be gone after watched"
    );
}

#[tokio::test]
async fn up_next_points_at_the_first_episode_of_a_fresh_show() {
    let t = test_app();
    let show = demo_show_id("Planet Earth II");

    let (status, up) = get(
        &t.app,
        &format!("/api/shows/{show}/up-next"),
        Some(&t.token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    // No progress yet -> the very first episode (S1E1 "Islands"), not resuming.
    assert_eq!(up["item"]["episodeTitle"], json!("Islands"));
    assert_eq!(up["resume"], json!(false));

    let (status, up) = get(&t.app, "/api/shows/ghost/up-next", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(up.is_null());
}

#[tokio::test]
async fn next_episode_walks_the_sequence_then_ends() {
    let t = test_app();
    let ep1 = demo_item_id("Islands"); // Planet Earth II S1E1
    let ep2 = demo_item_id("Mountains"); // S1E2 (last)

    let (status, next) = get(&t.app, &format!("/api/items/{ep1}/next"), Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(next["id"], json!(ep2));

    let (status, next) = get(&t.app, &format!("/api/items/{ep2}/next"), Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    assert!(next.is_null());

    // A movie is not part of any show sequence.
    let movie = demo_item_id("The Matrix");
    let (_, next) = get(&t.app, &format!("/api/items/{movie}/next"), Some(&t.token)).await;
    assert!(next.is_null());
}

#[tokio::test]
async fn following_lists_the_upcoming_episodes() {
    let t = test_app();
    let ep1 = demo_item_id("Islands"); // Planet Earth II S1E1
    let ep2 = demo_item_id("Mountains"); // S1E2 (last)

    let (status, list) = get(
        &t.app,
        &format!("/api/items/{ep1}/following"),
        Some(&t.token),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let ids: Vec<&str> = list
        .as_array()
        .unwrap()
        .iter()
        .map(|i| i["id"].as_str().unwrap())
        .collect();
    assert_eq!(ids, vec![ep2.as_str()]);

    let (_, list) = get(
        &t.app,
        &format!("/api/items/{ep2}/following"),
        Some(&t.token),
    )
    .await;
    assert_eq!(list.as_array().unwrap().len(), 0);
    let movie = demo_item_id("The Matrix");
    let (_, list) = get(
        &t.app,
        &format!("/api/items/{movie}/following"),
        Some(&t.token),
    )
    .await;
    assert_eq!(list.as_array().unwrap().len(), 0);
}
