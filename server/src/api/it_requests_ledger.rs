use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;
use crate::db;
use crate::model::{RequestKind, RequestStatus};

#[tokio::test]
async fn the_coverage_of_an_unknown_request_is_refused() {
    let t = test_app();

    let (status, _) = t
        .owner()
        .put("/api/requests/nope/coverage", json!({ "seasons": [1] }))
        .await;

    assert_ne!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_ledger_of_an_unknown_request_is_refused() {
    let t = test_app();

    let (status, _) = t.owner().get("/api/requests/nope/ledger").await;

    assert_ne!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_season_ledger_of_an_unknown_request_is_refused() {
    let t = test_app();

    let (status, _) = t.owner().get("/api/requests/nope/ledger/1").await;

    assert_ne!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_wanted_rows_of_an_unknown_request_are_empty() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/requests/nope/wanted").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!([]));
}

#[tokio::test]
async fn the_wanted_rows_of_a_request_say_which_episode_each_one_is() {
    let t = test_app();
    let request = db::NewRequest {
        id: "asked".into(),
        kind: RequestKind::Show,
        tmdb_id: 95396,
        title: "Severance".into(),
        year: None,
        poster_url: None,
        seasons: Some(vec![1]),
        episodes: None,
        status: RequestStatus::Approved,
        requested_by: None,
    };
    db::insert_request(&t.state.db, &request, 1).unwrap();
    let row = db::WantedRow {
        id: "w1".into(),
        request_id: Some("asked".into()),
        kind: "episode".into(),
        season: Some(1),
        episode: Some(2),
        status: "wanted".into(),
        ..db::WantedRow::default()
    };
    db::insert_wanted(&t.state.db, &[row], 1).unwrap();

    let (_, wanted) = t.owner().get("/api/requests/asked/wanted").await;

    assert_eq!(
        wanted,
        json!([{ "id": "w1", "season": 1, "episode": 2, "airDate": null, "status": "wanted" }])
    );
}
