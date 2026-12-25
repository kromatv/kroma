use std::sync::Arc;

use axum::http::StatusCode;
use kroma_requests::testing::FakeTmdb;
use serde_json::json;

use crate::api::test_support::{
    HeardCalls, TestApp, media_ticket_for, module_answering, raw, test_app, test_app_with_tmdb,
    ticketed,
};

const STREAM: &str = "/api/trailers/movie/1061474/qu5n7RALVpE/stream";
const PREPARE: &str = "/api/trailers/movie/1061474/qu5n7RALVpE/prepare";

fn module_refusing_to_fetch(t: &TestApp) -> HeardCalls {
    module_answering(
        t,
        ("tv.kroma.stub", "trailer"),
        Arc::new(|_, _| Some(json!({ "Err": "the source refused" }))),
    )
}

async fn standing(t: &TestApp, uri: &str) -> (StatusCode, serde_json::Value) {
    t.owner().post(uri, None).await
}

fn prepared(t: &TestApp) {
    let dir = t.state.config.data_dir.join("trailers");
    std::fs::create_dir_all(&dir).unwrap();
    std::fs::write(dir.join("qu5n7RALVpE.mp4"), vec![7u8; 100]).unwrap();
}

#[tokio::test]
async fn without_a_tmdb_key_the_list_is_empty_and_nothing_plays() {
    let t = test_app();

    let (status, body) = t.owner().get("/api/trailers/movie/1061474").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "playable": false, "trailers": [] }));
}

#[tokio::test]
async fn the_list_needs_a_session() {
    let t = test_app();

    let (status, _) = t.signed_out().get("/api/trailers/movie/1061474").await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_kind_that_is_neither_a_film_nor_a_show_is_a_404() {
    let t = test_app();

    let (status, _) = t.owner().get("/api/trailers/album/1").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn preparing_with_no_module_answering_is_a_404() {
    let t = test_app();

    let (status, _) = t
        .owner()
        .post("/api/trailers/movie/1061474/qu5n7RALVpE/prepare", None)
        .await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_prepared_trailer_streams_in_ranges_to_a_media_ticket() {
    let t = test_app();
    prepared(&t);
    let ticket = media_ticket_for(&t.state, &t.token);

    let (status, headers, _) = raw(
        &t.app,
        "GET",
        &ticketed(STREAM, &ticket),
        None,
        None,
        &[("range", "bytes=0-9")],
    )
    .await;

    assert_eq!(status, StatusCode::PARTIAL_CONTENT);
    assert_eq!(headers["content-range"], "bytes 0-9/100");
    assert_eq!(headers["content-type"], "video/mp4");
}

#[tokio::test]
async fn a_stream_with_no_credential_is_refused() {
    let t = test_app();
    prepared(&t);

    let (status, _, _) = raw(&t.app, "GET", STREAM, None, None, &[]).await;

    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn a_trailer_never_prepared_is_a_404_even_with_a_ticket() {
    let t = test_app();
    let ticket = media_ticket_for(&t.state, &t.token);

    let (status, _, _) = raw(&t.app, "GET", &ticketed(STREAM, &ticket), None, None, &[]).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
}

#[tokio::test]
async fn a_list_asked_again_is_answered_the_same_without_asking_tmdb() {
    let t = test_app_with_tmdb();
    let trailer = json!({ "key": "qu5n7RALVpE", "site": "YouTube", "type": "Trailer", "iso_639_1": "en", "name": "Official Trailer", "official": true });
    let tmdb = FakeTmdb::start_shared(move |_| {
        (
            200,
            json!({ "original_language": "en", "videos": { "results": [trailer.clone()] } }),
        )
    });
    let (_, first) = t.owner().get("/api/trailers/movie/1061474").await;

    let (status, again) = t.owner().get("/api/trailers/movie/1061474").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(again, first);
    assert_eq!(again["trailers"][0]["video"], "qu5n7RALVpE");
    assert_eq!(tmdb.requests().len(), 1);
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_listed_trailer_is_fetched_by_the_module_until_it_says_how_it_went() {
    let t = test_app_with_tmdb();
    let heard = module_refusing_to_fetch(&t);
    let trailer = json!({ "key": "qu5n7RALVpE", "site": "YouTube", "type": "Trailer", "iso_639_1": "en", "name": "Official Trailer", "official": true });
    let _tmdb = FakeTmdb::start_shared(move |_| {
        (
            200,
            json!({ "original_language": "en", "videos": { "results": [trailer.clone()] } }),
        )
    });
    let (_, listed) = t.owner().get("/api/trailers/movie/1061474").await;

    let (status, mut standing_now) = standing(&t, PREPARE).await;
    let first = standing_now.clone();
    while standing_now == json!({ "status": "preparing" }) {
        tokio::time::sleep(std::time::Duration::from_millis(10)).await;
        standing_now = standing(&t, PREPARE).await.1;
    }

    assert_eq!(listed["playable"], true);
    assert_eq!(
        (status, first),
        (StatusCode::OK, json!({ "status": "preparing" }))
    );
    assert_eq!(standing_now, json!({ "status": "failed" }));
    let heard = heard.lock().unwrap();
    assert_eq!(heard[0].path, "trailer/fetch");
    assert_eq!(heard[0].body["video"], "qu5n7RALVpE");
}

#[tokio::test]
async fn a_video_the_title_does_not_list_is_never_fetched() {
    let t = test_app_with_tmdb();
    let heard = module_refusing_to_fetch(&t);
    let another = json!({ "key": "another", "site": "YouTube", "type": "Trailer", "iso_639_1": "en", "name": "Official Trailer", "official": true });
    let _tmdb = FakeTmdb::start_shared(move |_| {
        (
            200,
            json!({ "original_language": "en", "videos": { "results": [another.clone()] } }),
        )
    });

    let (film, _) = standing(&t, PREPARE).await;
    let (show, _) = standing(&t, "/api/trailers/tv/1396/qu5n7RALVpE/prepare").await;

    assert_eq!(film, StatusCode::NOT_FOUND);
    assert_eq!(show, StatusCode::NOT_FOUND);
    assert!(heard.lock().unwrap().is_empty());
}

#[tokio::test]
async fn a_shows_trailer_streams_and_a_kind_nobody_knows_does_not() {
    let t = test_app();
    prepared(&t);
    let ticket = media_ticket_for(&t.state, &t.token);
    let stream_of = |kind: &str| {
        ticketed(
            &format!("/api/trailers/{kind}/1396/qu5n7RALVpE/stream"),
            &ticket,
        )
    };

    let (show, _, _) = raw(&t.app, "GET", &stream_of("tv"), None, None, &[]).await;
    let (album, _, _) = raw(&t.app, "GET", &stream_of("album"), None, None, &[]).await;

    assert_eq!(show, StatusCode::OK);
    assert_eq!(album, StatusCode::NOT_FOUND);
}
