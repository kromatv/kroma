//! Integration tests for the read-only catalogue query surface: library-scoped
//! browse + pagination on `media.rs` and `search.rs`, the themed recommendation
//! rows (`recommend.rs`), the TMDB-gated metadata handler (`metadata.rs`), and
//! the public theme-song endpoint (`themes.rs`). No network, ffmpeg, or disk
//! assets are reached.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{demo_item_id, demo_show_id, raw, store_settings, test_app};

mod bearer;
mod ticket;

async fn movies_library_id(t: &crate::api::test_support::TestApp) -> String {
    let (_, libs) = t.owner().get("/api/libraries").await;
    libs.as_array()
        .unwrap()
        .iter()
        .find(|l| l["kind"] == json!("movies"))
        .expect("movies library")["id"]
        .as_str()
        .unwrap()
        .to_string()
}

#[tokio::test]
async fn items_and_movies_filter_by_library() {
    let t = test_app();
    let movies = movies_library_id(&t).await;

    let (status, all) = t.owner().get("/api/items").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(all.as_array().map(Vec::len), Some(10));

    let (status, scoped) = t.owner().get(&format!("/api/items?library={movies}")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(scoped.as_array().map(Vec::len), Some(6));

    let (_, m) = t
        .owner()
        .get(&format!("/api/movies?library={movies}"))
        .await;
    assert_eq!(m.as_array().map(Vec::len), Some(6));

    let (status, none) = t.owner().get("/api/items?library=ghost-lib").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(none.as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn shows_list_carries_progress_for_an_authed_caller() {
    let t = test_app();
    let (status, shows) = t.owner().get("/api/shows").await;
    assert_eq!(status, StatusCode::OK);
    let shows = shows.as_array().expect("shows array");
    assert_eq!(shows.len(), 2, "both demo shows list");
    assert!(shows.iter().all(|s| s["id"].is_string()));
    assert!(shows.iter().any(|s| s["title"] == json!("The Office")));
}

#[tokio::test]
async fn shows_scoped_to_the_movies_library_is_empty() {
    let t = test_app();
    let movies = movies_library_id(&t).await;
    let (status, shows) = t.owner().get(&format!("/api/shows?library={movies}")).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        shows.as_array().map(Vec::len),
        Some(0),
        "no shows live in the movies library"
    );
}

#[tokio::test]
async fn search_honours_the_limit() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/search?q=the&limit=1").await;
    assert_eq!(status, StatusCode::OK);
    assert!(body["results"].as_array().map(Vec::len).unwrap_or(0) <= 1);
}

#[tokio::test]
async fn search_scoped_to_a_library_excludes_other_libraries() {
    let t = test_app();
    let movies = movies_library_id(&t).await;

    let (_, in_scope) = t
        .owner()
        .get(&format!("/api/search?q=Matrix&library={movies}"))
        .await;
    assert!(in_scope["results"].as_array().map(Vec::len).unwrap_or(0) >= 1);

    let (status, out) = t
        .owner()
        .get("/api/search?q=Matrix&library=ghost-lib")
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(out["results"].as_array().map(Vec::len), Some(0));
}

#[tokio::test]
async fn search_surfaces_an_episode_hit_as_episode() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/search?q=Dundies").await;
    assert_eq!(status, StatusCode::OK);
    let results = body["results"].as_array().expect("results");
    assert!(
        results
            .iter()
            .any(|r| r["type"] == json!("episode")
                && r["item"]["episodeTitle"] == json!("The Dundies")),
        "expected an episode hit for 'The Dundies': {results:?}"
    );
}

#[tokio::test]
async fn themed_row_is_empty_for_a_blank_query_and_an_array_otherwise() {
    let t = test_app();

    let (status, empty) = t.owner().get("/api/themed?q=%20").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(empty.as_array().map(Vec::len), Some(0));

    let (status, row) = t.owner().get("/api/themed?q=space%20opera").await;
    assert_eq!(status, StatusCode::OK);
    assert!(row.is_array());
}

#[tokio::test]
async fn show_metadata_is_unavailable_without_a_tmdb_key() {
    let t = test_app();
    let id = crate::api::test_support::demo_show_id("The Office");
    let (status, _) = t.owner().get(&format!("/api/shows/{id}/metadata")).await;
    assert_eq!(status, StatusCode::SERVICE_UNAVAILABLE);
}

#[tokio::test]
async fn metadata_routes_require_a_session() {
    let t = test_app();
    let id = demo_item_id("The Matrix");
    let (status, _) = t
        .signed_out()
        .get(&format!("/api/items/{id}/metadata"))
        .await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

fn enable_theme_songs(t: &crate::api::test_support::TestApp) {
    store_settings(t, &[("themeSongs", json!(true))]);
}

#[tokio::test]
async fn theme_endpoint_404s_when_the_feature_is_off() {
    let t = test_app();
    let (status, _) = t.signed_out().get("/api/themes/123.mp3").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn theme_endpoint_rejects_unsafe_names_then_404s_a_missing_file() {
    let t = test_app();
    enable_theme_songs(&t);

    let (status, _) = t.signed_out().get("/api/themes/evil.txt").await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    let (status, _) = t.signed_out().get("/api/themes/424242.mp3").await;
    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn splash_is_public_and_serves_only_backdrop_captions() {
    let t = test_app();

    let (status, body) = t.signed_out().get("/api/splash").await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!([]));

    // The show's year goes, so the caption has to read the release date.
    let movie = demo_item_id("The Matrix");
    let show = demo_show_id("The Office");
    {
        let conn = t.state.db.get().unwrap();
        for (kind, id) in [("item", movie.as_str()), ("show", show.as_str())] {
            conn.execute(
                "INSERT INTO metadata_core \
                 (subject_kind,subject_id,rating,backdrop_url,release_date,updated_at) \
                 VALUES (?1,?2,8.5,'/api/images/b.webp','2005-03-24',0)",
                (kind, id),
            )
            .unwrap();
        }
        conn.execute(
            "UPDATE shows SET year = NULL WHERE id = ?1",
            (show.as_str(),),
        )
        .unwrap();
    }

    let (status, body) = t.signed_out().get("/api/splash").await;
    assert_eq!(status, StatusCode::OK);
    let entries = body.as_array().unwrap();
    assert_eq!(entries.len(), 2);
    for e in entries {
        assert_eq!(e["backdropUrl"], json!("/api/images/b.webp"));
        assert!(e["title"].as_str().is_some_and(|s| !s.is_empty()));
        assert!(e.get("id").is_none());
        assert!(e.get("metadata").is_none());
    }
    let kinds: Vec<_> = entries
        .iter()
        .map(|e| e["kind"].as_str().unwrap())
        .collect();
    assert!(kinds.contains(&"movie") && kinds.contains(&"show"));
    let show_entry = entries.iter().find(|e| e["kind"] == json!("show")).unwrap();
    assert_eq!(show_entry["year"], json!(2005));
}

#[tokio::test]
async fn splash_draws_from_the_listings_a_viewer_already_had_read() {
    let t = test_app();
    let library = movies_library_id(&t).await;
    for number in 0..12 {
        t.state
            .db
            .execute(
                "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
                 VALUES (?1,'movie',?1,'mkv',?2,'t',json_object('tmdbId',1,'tmdbUrl','x', \
                     'genres',json_array(),'backdropUrl','/api/images/b.webp'))",
                (format!("film-{number}"), &library),
            )
            .unwrap();
    }

    let (_, before) = t.signed_out().get("/api/splash").await;
    t.owner().get("/api/movies?view=card").await;
    t.owner().get("/api/shows").await;
    let (_, after) = t.signed_out().get("/api/splash").await;

    assert_eq!(before, json!([]));
    assert_eq!(after.as_array().unwrap().len(), 12);
}

#[tokio::test]
async fn a_cached_theme_is_served_with_a_week_of_cache() {
    let t = test_app();
    enable_theme_songs(&t);
    let dir = crate::infra::theme::themes_dir(&t.state.config.data_dir);
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("424242.mp3"), b"ID3fake-mp3-bytes").unwrap();

    let (status, headers, _) = raw(&t.app, "GET", "/api/themes/424242.mp3", None, None, &[]).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers["cache-control"], "public, max-age=604800");
}

#[tokio::test]
async fn search_surfaces_a_show_hit_as_show() {
    let t = test_app();
    let (status, body) = t.owner().get("/api/search?q=Office").await;
    assert_eq!(status, StatusCode::OK);
    let results = body["results"].as_array().expect("results");
    let show = results
        .iter()
        .find(|r| r["type"] == json!("show"))
        .expect("a show hit");
    assert_eq!(show["show"]["title"], json!("The Office"));

    let movies = movies_library_id(&t).await;
    let (_, scoped) = t
        .owner()
        .get(&format!("/api/search?q=Office&library={movies}"))
        .await;
    let results = scoped["results"].as_array().expect("results");
    assert!(
        !results.iter().any(|r| r["type"] == json!("show")),
        "{scoped}"
    );
}
