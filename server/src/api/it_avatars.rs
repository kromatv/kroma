use axum::http::{header, StatusCode};
use serde_json::{json, Value};

use crate::api::test_support::{fetch, test_app};

fn rows(body: &Value) -> Vec<(&str, usize)> {
    body["rows"]
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|row| Some((row["id"].as_str()?, row["avatars"].as_array()?.len())))
        .collect()
}

#[tokio::test]
async fn a_person_without_an_account_yet_sees_every_avatar() {
    let t = test_app();

    let (status, body) = t.signed_out().get("/api/avatars").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        rows(&body),
        ["hello", "party", "films", "feelings", "easy", "fun"].map(|id| (id, 12))
    );
    assert_eq!(
        body["rows"][2]["avatars"][0],
        json!({ "id": "popcorn", "url": "/api/avatars/popcorn.webp" })
    );
}

#[tokio::test]
async fn an_avatar_is_served_still_small_and_moving() {
    let t = test_app();

    let (_, still, large) = fetch(&t.app, "/api/avatars/popcorn.webp", None, &[]).await;
    let (_, _, small) = fetch(&t.app, "/api/avatars/popcorn.webp?w=160", None, &[]).await;
    let (status, moving, _) = fetch(&t.app, "/api/avatars/popcorn.avif", None, &[]).await;

    assert_eq!(still[header::CONTENT_TYPE], "image/webp");
    assert!(small.len() < large.len());
    assert_eq!(status, StatusCode::OK);
    assert_eq!(moving[header::CONTENT_TYPE], "image/avif");
    assert_eq!(moving[header::CACHE_CONTROL], "public, max-age=604800");
}

#[tokio::test]
async fn a_picture_the_client_still_holds_is_not_sent_again() {
    let t = test_app();
    let (_, first, _) = fetch(&t.app, "/api/avatars/wave.webp", None, &[]).await;
    let tag = first[header::ETAG].to_str().expect("ascii");

    let held = [("if-none-match", tag)];
    let (status, _, body) = fetch(&t.app, "/api/avatars/wave.webp", None, &held).await;

    assert_eq!(status, StatusCode::NOT_MODIFIED);
    assert!(body.is_empty());
}

#[tokio::test]
async fn a_picture_that_is_not_an_avatar_is_not_found() {
    let t = test_app();

    let (status, body) = t.signed_out().get("/api/avatars/nobody.webp").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["error"], json!("avatar not found"));
}
