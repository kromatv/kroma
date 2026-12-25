//! Integration tests for the sign-in artwork (`splash.rs`). No network is
//! reached: every picture is already on disk.

use axum::http::{StatusCode, header};
use serde_json::json;

use crate::api::test_support::{TestApp, demo_item_id, demo_show_id, fetch, test_app};

const HOSTED: &str = "https://image.tmdb.org/t/p/w780/aBc123.jpg";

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
    let (_, libraries) = t.owner().get("/api/libraries").await;
    let library = libraries[0]["id"].as_str().unwrap();
    for number in 0..12 {
        t.state
            .db
            .execute(
                "INSERT INTO items (id,kind,title,container,library,added_at,metadata) \
                 VALUES (?1,'movie',?1,'mkv',?2,'t',json_object('tmdbId',1,'tmdbUrl','x', \
                     'genres',json_array(),'backdropUrl','/api/images/b.webp'))",
                (format!("film-{number}"), library),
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

fn give_backdrop(t: &TestApp, film: &str, backdrop: &str) {
    t.state
        .db
        .execute(
            "INSERT INTO metadata_core (subject_kind,subject_id,backdrop_url,updated_at) \
             VALUES ('item',?1,?2,0)",
            (demo_item_id(film), backdrop),
        )
        .unwrap();
}

fn keep_picture(t: &TestApp, name: &str, bytes: &[u8]) {
    let path = crate::infra::image::images_dir(&t.state.config.data_dir).join(name);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, bytes).unwrap();
}

#[tokio::test]
async fn the_picture_of_a_draw_is_the_one_of_the_first_cover_it_answers_with() {
    let t = test_app();
    for film in ["The Matrix", "Sintel"] {
        give_backdrop(&t, film, &format!("/api/images/{}.webp", film.len()));
        keep_picture(&t, &format!("{}.webp", film.len()), film.as_bytes());
    }

    for draw in 0..8 {
        let (_, covers) = t
            .signed_out()
            .get(&format!("/api/splash?draw={draw}"))
            .await;
        let path = format!("/api/images/splash/{draw}");
        let (status, headers, body) = fetch(&t.app, &path, None, &[]).await;

        assert_eq!(status, StatusCode::OK);
        assert_eq!(covers[0]["backdropUrl"], json!(path));
        assert_eq!(covers[0]["title"].as_str().unwrap().as_bytes(), &body[..]);
        assert_eq!(headers[header::CACHE_CONTROL], "private, max-age=600");
        assert_ne!(covers[1]["backdropUrl"], json!(path));
    }
}

#[tokio::test]
async fn a_first_cover_the_provider_hosts_is_served_by_this_server() {
    let t = test_app();
    give_backdrop(&t, "The Matrix", HOSTED);
    keep_picture(&t, "tmdb/w780-aBc123.jpg", b"the cover");

    let (status, headers, body) = fetch(&t.app, "/api/images/splash/7?w=960", None, &[]).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(headers[header::CONTENT_TYPE], "image/jpeg");
    assert_eq!(&body[..], b"the cover");
}

#[tokio::test]
async fn a_draw_with_no_picture_to_show_answers_empty() {
    let t = test_app();
    let (nothing_held, _) = t.signed_out().get("/api/images/splash/7").await;
    give_backdrop(&t, "The Matrix", "https://elsewhere.example/cover.jpg");

    let (somewhere_else, _) = t.signed_out().get("/api/images/splash/7").await;
    let (_, covers) = t.signed_out().get("/api/splash?draw=7").await;

    assert_eq!(nothing_held, StatusCode::NO_CONTENT);
    assert_eq!(somewhere_else, StatusCode::NO_CONTENT);
    assert_eq!(
        covers[0]["backdropUrl"],
        json!("https://elsewhere.example/cover.jpg")
    );
}

#[tokio::test]
async fn a_picture_that_is_gone_answers_empty() {
    let t = test_app();
    give_backdrop(&t, "The Matrix", "/api/images/feedfeedfeedfeed.webp");

    let (status, _) = t.signed_out().get("/api/images/splash/7").await;

    assert_eq!(status, StatusCode::NO_CONTENT);
}
