use axum::http::StatusCode;
use kroma_requests::testing::FakeTmdb;
use serde_json::json;

use crate::api::test_support::{TestApp, seed_session, test_app, test_app_with_tmdb};
use crate::db;
use crate::model::{MinAvailability, MonitoredTitle, Permission, RequestKind};

fn admin(t: &TestApp) -> String {
    seed_session(
        &t.state,
        "lib@test.dev",
        "librarian",
        &[Permission::LibraryManage],
    )
    .1
}

fn viewer(t: &TestApp) -> String {
    seed_session(&t.state, "view@test.dev", "viewer", &[Permission::Playback]).1
}

fn seed_monitored(t: &TestApp, tmdb_id: u64) {
    db::upsert_monitored(
        &t.state.db,
        &MonitoredTitle {
            kind: RequestKind::Show,
            tmdb_id,
            title: "Severance".into(),
            year: Some(2022),
            seasons: vec![1],
            monitor_new_seasons: true,
            min_availability: MinAvailability::Released,
            last_season: Some(1),
            added_at: 1,
            updated_at: 1,
            original_language: Some("en-US".into()),
            ..MonitoredTitle::default()
        },
    )
    .unwrap();
    let row = db::WantedRow {
        id: db::unit_id("episode", tmdb_id, Some(1), Some(1)),
        kind: "episode".into(),
        tmdb_id,
        title: "Severance".into(),
        season: Some(1),
        episode: Some(1),
        air_date: Some("2022-02-18".into()),
        status: "wanted".into(),
        ..db::WantedRow::default()
    };
    db::insert_wanted(&t.state.db, &[row], 1).unwrap();
}

#[tokio::test]
async fn monitoring_is_for_library_managers_only() {
    let t = test_app();
    let token = viewer(&t);

    let (status, _) = t.signed_in(&token).get("/api/monitoring").await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn the_list_tallies_each_monitored_title() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);

    let (status, body) = t.signed_in(&token).get("/api/monitoring").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body[0]["title"], json!("Severance"));
    assert_eq!(body[0]["tmdbId"], json!(95396));
    assert_eq!(body[0]["missing"], json!(1));
    assert_eq!(body[0]["seasons"], json!([1]));
    assert!(body[0].get("knownEpisodes").is_none());
}

#[tokio::test]
async fn a_title_nobody_monitors_is_not_found() {
    let t = test_app();
    let token = admin(&t);

    let (status, _) = t.signed_in(&token).get("/api/monitoring/show/1").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_monitored_title_is_read_back() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);

    let (status, body) = t.signed_in(&token).get("/api/monitoring/show/95396").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["monitorNewSeasons"], json!(true));
    assert_eq!(body["minAvailability"], json!("released"));
}

#[tokio::test]
async fn whether_a_title_is_followed_is_answered_either_way() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);
    let of = |tmdb_id: u64| format!("/api/monitoring/show/{tmdb_id}/followed");

    let (followed, yes) = t.signed_in(&token).get(&of(95396)).await;
    let (stranger, no) = t.signed_in(&token).get(&of(1)).await;

    assert_eq!((followed, yes), (StatusCode::OK, json!(true)));
    assert_eq!((stranger, no), (StatusCode::OK, json!(false)));
}

#[tokio::test]
async fn an_unknown_kind_is_refused() {
    let t = test_app();
    let token = admin(&t);

    let (status, _) = t.signed_in(&token).get("/api/monitoring/album/1").await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn unmonitoring_drops_the_title_and_says_whether_it_was_there() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);

    let (_, first) = t
        .signed_in(&token)
        .delete("/api/monitoring/show/95396")
        .await;
    let (_, second) = t
        .signed_in(&token)
        .delete("/api/monitoring/show/95396")
        .await;
    let (_, list) = t.signed_in(&token).get("/api/monitoring").await;

    assert_eq!(first["ok"], json!(true));
    assert_eq!(second["ok"], json!(false));
    assert_eq!(list, json!([]));
}

#[tokio::test]
async fn a_movie_has_no_episodes_to_switch() {
    let t = test_app();
    let token = admin(&t);

    let (status, _) = t
        .signed_in(&token)
        .put(
            "/api/monitoring/movie/603/episodes",
            json!({ "episodes": [] }),
        )
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn switching_episodes_of_an_unmonitored_show_is_refused() {
    let t = test_app();
    let token = admin(&t);

    let (status, body) = t
        .signed_in(&token)
        .put(
            "/api/monitoring/show/1/episodes",
            json!({ "seasons": [{ "season": 1, "monitored": true }] }),
        )
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(body.to_string().contains("not monitored"), "{body}");
}

#[tokio::test]
async fn a_bulk_change_is_bounded() {
    let t = test_app();
    let token = admin(&t);
    let manager = t.signed_in(&token);
    let changed = async |count: usize| {
        let titles = vec![json!({ "kind": "movie", "tmdbId": 1 }); count];
        let uri = "/api/monitoring/bulk";
        manager.post(uri, json!({ "titles": titles })).await.0
    };

    assert_eq!(changed(500).await, StatusCode::OK);
    assert_eq!(changed(501).await, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_bulk_change_reports_each_title_it_could_not_set() {
    let t = test_app();
    let token = admin(&t);

    let (status, body) = t
        .signed_in(&token)
        .post(
            "/api/monitoring/bulk",
            json!({ "titles": [{ "kind": "movie", "tmdbId": 1 }], "preset": "all" }),
        )
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["monitored"], json!(0));
    assert_eq!(body["failed"][0]["tmdbId"], json!(1));
}

#[tokio::test]
async fn the_library_index_lists_a_title_nothing_monitors() {
    let t = test_app();
    let token = admin(&t);
    t.sql("INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('l1','Films','movies','/m','now');
             INSERT INTO items (id,kind,title,year,container,library,added_at)
                 VALUES ('m1','movie','Dune',2021,'mkv','l1','2026-01-01');");

    let (status, body) = t.signed_in(&token).get("/api/monitoring/library").await;

    assert_eq!(status, StatusCode::OK);
    let dune = body
        .as_array()
        .unwrap()
        .iter()
        .find(|row| row["title"] == json!("Dune"))
        .expect("the film on disk is in the index");
    assert_eq!(dune["monitored"], json!(false));
    assert_eq!(dune["onDisk"], json!(1));
    assert_eq!(dune["kind"], json!("movie"));
}

#[tokio::test]
async fn monitoring_a_title_without_a_tmdb_key_is_refused() {
    let t = test_app();
    let token = admin(&t);

    let (status, _) = t
        .signed_in(&token)
        .put("/api/monitoring/show/95396", json!({ "searchNow": true }))
        .await;

    assert_ne!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_search_without_an_acquisition_module_says_so() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);

    let (status, body) = t
        .signed_in(&token)
        .post("/api/monitoring/show/95396/search", None)
        .await;

    assert_eq!(status, StatusCode::OK);
    assert!(body.to_string().contains("noModule"), "{body}");
}

#[tokio::test]
async fn a_search_narrowed_to_units_still_asks() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);

    let (status, body) = t
        .signed_in(&token)
        .post(
            "/api/monitoring/show/95396/search",
            json!({ "units": [{ "season": 1, "episode": 1 }] }),
        )
        .await;

    assert_eq!(status, StatusCode::OK);
    assert!(body.to_string().contains("noModule"), "{body}");
}

#[tokio::test]
async fn a_search_for_an_unknown_kind_is_refused() {
    let t = test_app();
    let token = admin(&t);

    let (status, _) = t
        .signed_in(&token)
        .post("/api/monitoring/album/1/search", None)
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_ledger_without_a_tmdb_key_is_refused() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);

    let (status, _) = t
        .signed_in(&token)
        .get("/api/monitoring/show/95396/ledger")
        .await;

    assert_ne!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_season_ledger_without_a_tmdb_key_is_refused() {
    let t = test_app();
    let token = admin(&t);
    seed_monitored(&t, 95396);

    let (status, _) = t
        .signed_in(&token)
        .get("/api/monitoring/show/95396/ledger/1")
        .await;

    assert_ne!(status, StatusCode::OK);
}

#[tokio::test]
async fn a_season_ledger_for_an_unknown_kind_is_refused() {
    let t = test_app();
    let token = admin(&t);

    let (status, _) = t
        .signed_in(&token)
        .get("/api/monitoring/album/1/ledger/1")
        .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_title_monitored_with_a_search_answers_with_what_became_of_it() {
    let t = test_app_with_tmdb();
    let _tmdb = FakeTmdb::start_shared(|_| (200, json!({ "title": "The Matrix" })));

    let (status, body) = t
        .owner()
        .put("/api/monitoring/movie/603", json!({ "searchNow": true }))
        .await;

    assert_eq!(status, StatusCode::OK, "{body}");
    assert_eq!(body["title"], json!("The Matrix"));
    assert!(body["search"].to_string().contains("noModule"), "{body}");
}
