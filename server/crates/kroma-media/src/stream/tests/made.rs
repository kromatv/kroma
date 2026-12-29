use super::*;

#[tokio::test]
async fn bytes_made_from_a_film_that_is_gone_are_not_found() {
    let gone = Path::new("/nonexistent/kroma/film.mkv");

    let made = stream_made((gone, "film-1", 8), &HeaderMap::new(), |_| Body::from("x")).await;

    assert_eq!(made.status(), StatusCode::NOT_FOUND);
    assert!(!made.headers().contains_key(header::ETAG));
}

#[tokio::test]
async fn a_range_past_the_end_of_what_is_made_is_not_satisfiable() {
    let file = scratch_file();
    let asked = HeaderMap::from_iter([(header::RANGE, HeaderValue::from_static("bytes=8-"))]);

    let made = stream_made((file.path(), "film-1", 8), &asked, |_| Body::from("x")).await;
    let (status, headers, body) = answered(made).await;

    assert_eq!(status, StatusCode::RANGE_NOT_SATISFIABLE);
    assert_eq!(headers[header::CONTENT_RANGE], "bytes */8");
    assert_ne!(body, b"x");
}
