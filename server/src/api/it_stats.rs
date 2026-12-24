use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;
use crate::model::PlayRecord;

#[tokio::test]
async fn stats_top_users_and_history_return_their_shapes() {
    let t = test_app();

    let (status, top) = t.owner().get("/api/admin/stats/top-users?days=7").await;
    assert_eq!(status, StatusCode::OK);
    let owner = &top["users"][0];
    assert!(owner["userId"].is_string(), "{top}");
    assert_eq!(owner["byKind"]["movie"], json!(0));
    assert_eq!(owner["byKind"]["tv"], json!(0));

    let (status, hist) = t.owner().get("/api/admin/stats/history?days=28").await;
    assert_eq!(status, StatusCode::OK);
    // 28 days -> at least one weekly bucket; totals default to zero with no history.
    assert!(hist["buckets"]
        .as_array()
        .map(|b| !b.is_empty())
        .unwrap_or(false));
    assert_eq!(hist["totalFilmsMs"], json!(0));
    assert_eq!(hist["totalTvMs"], json!(0));
}

#[tokio::test]
async fn the_watch_log_is_the_owners_to_read_and_a_member_gets_only_their_own() {
    let t = test_app();
    let (member_id, member_token) = t.member("log-member");

    let (status, page) = t.owner().get("/api/admin/stats/plays").await;
    assert_eq!(status, StatusCode::OK);
    assert!(page["plays"].is_array());
    assert!(page["total"].is_number());

    let (status, _) = t
        .signed_in(&member_token)
        .get("/api/admin/stats/plays")
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = t
        .signed_in(&member_token)
        .get(&format!("/api/admin/stats/plays?user={member_id}"))
        .await;
    assert_eq!(status, StatusCode::OK);
    let (status, _) = t
        .signed_in(&member_token)
        .get("/api/admin/stats/plays?user=somebody-else")
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_column_the_table_does_not_have_cannot_order_it() {
    let t = test_app();

    let (status, _) = t
        .owner()
        .get("/api/admin/stats/plays?sort=endedAt:asc")
        .await;
    assert_eq!(status, StatusCode::OK);

    for sort in ["rowid:asc", "endedAt:sideways", "title%3B%20DROP"] {
        let (status, _) = t
            .owner()
            .get(&format!("/api/admin/stats/plays?sort={sort}"))
            .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{sort}");
    }
}

#[tokio::test]
async fn every_kind_gets_a_most_watched_column_and_a_filter_the_log_can_answer() {
    let t = test_app();

    let (status, panel) = t.owner().get("/api/admin/stats/most-watched").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        panel["columns"]
            .as_array()
            .unwrap()
            .iter()
            .map(|c| c["kind"].as_str().unwrap())
            .collect::<Vec<_>>(),
        ["movie", "tv"]
    );

    let (status, filter) = t.owner().get("/api/admin/stats/libraries").await;
    assert_eq!(status, StatusCode::OK);
    assert!(filter["libraries"].is_array());
}

#[tokio::test]
async fn a_most_watched_column_stops_at_twenty_entries() {
    let t = test_app();
    let now = time::OffsetDateTime::now_utc().unix_timestamp();
    for at in 0..25 {
        crate::db::record_play(
            &t.state.db,
            &PlayRecord {
                user_id: Some("u1".into()),
                username: Some("alice".into()),
                item_id: Some(format!("film-{at}")),
                kind: "movie".into(),
                title: format!("Film {at}"),
                started_at: now - 60,
                ended_at: now,
                watched_ms: 60_000,
                ..Default::default()
            },
        )
        .unwrap();
    }

    let (status, panel) = t.owner().get("/api/admin/stats/most-watched").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(panel["columns"][0]["entries"].as_array().unwrap().len(), 20);
}

#[tokio::test]
async fn a_kind_the_server_does_not_hold_is_refused_rather_than_ignored() {
    let t = test_app();

    let (status, _) = t.owner().get("/api/admin/stats/history?kind=tv").await;
    assert_eq!(status, StatusCode::OK);

    let (status, _) = t
        .owner()
        .get("/api/admin/stats/history?kind=cassette")
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn stats_are_admin_only() {
    let t = test_app();
    let m = t.member("stats-member").1;
    for uri in [
        "/api/admin/stats/top-users",
        "/api/admin/stats/history",
        "/api/admin/stats/most-watched",
        "/api/admin/stats/libraries",
        "/api/admin/stats/overview",
    ] {
        let (status, _) = t.signed_in(&m).get(uri).await;
        assert_eq!(status, StatusCode::FORBIDDEN, "{uri} should be admin-only");
    }
}

#[tokio::test]
async fn a_finished_session_lands_in_the_watch_history_chart() {
    let t = test_app();
    let movie = crate::api::test_support::demo_item_id("The Matrix");
    t.owner()
        .post(
            "/api/playback/ping",
            json!({ "sessionId": "sess-history", "itemId": movie, "positionMs": 0 }),
        )
        .await;
    t.owner()
        .post("/api/playback/stop", json!({ "sessionId": "sess-history" }))
        .await;

    let (status, body) = t.owner().get("/api/admin/stats/history?days=28").await;
    assert_eq!(status, StatusCode::OK);
    let buckets = body["buckets"].as_array().expect("buckets");
    assert_eq!(
        body["bucketDays"],
        json!(1),
        "a month is short enough for days"
    );
    assert_eq!(buckets.len(), 28, "{body}");
    assert!(buckets.iter().all(|b| b["tvMs"] == json!(0)), "{body}");
    assert_eq!(body["totalTvMs"], json!(0));
    assert_eq!(body["totals"]["tv"], json!(0));
    assert_eq!(body["totalFilmsMs"], buckets[27]["filmsMs"]);
    assert_eq!(body["totals"]["movie"], buckets[27]["filmsMs"]);

    let episode = crate::api::test_support::demo_item_id("Islands");
    t.owner()
        .post(
            "/api/playback/ping",
            json!({ "sessionId": "sess-tv", "itemId": episode, "positionMs": 0 }),
        )
        .await;
    t.owner()
        .post("/api/playback/stop", json!({ "sessionId": "sess-tv" }))
        .await;
    let (_, body) = t.owner().get("/api/admin/stats/history?days=28").await;
    let buckets = body["buckets"].as_array().expect("buckets");
    assert_eq!(body["totalTvMs"], buckets[27]["tvMs"]);

    let (status, top) = t.owner().get("/api/admin/stats/top-users?days=7").await;
    assert_eq!(status, StatusCode::OK);
    assert!(
        top["users"]
            .as_array()
            .unwrap()
            .iter()
            .any(|u| u["username"] == json!("owner")),
        "the viewer is in the leaderboard: {top}"
    );
}
