use axum::body::Body;
use axum::http::{Request, StatusCode};
use kroma::http::{Loopback, Response};
use kroma::points::embedder;
use kroma::testing::blocking;
use tower::ServiceExt;

use crate::support::{self, Embedder};

async fn post(method: &'static str, content_type: &'static str, body: Vec<u8>) -> Response {
    let host = support::embedder().await;
    let found = &kroma::point::Hosted::host(&host).contributions(embedder::POINT)[0];
    let url = format!("{}/_port/embedder/{method}", found.base_url);
    let token = format!("Bearer {}", found.token);
    blocking(move || {
        Loopback::new()
            .header("authorization", token)
            .post_bytes(&url, content_type, &body)
            .unwrap()
    })
    .await
}

#[tokio::test]
async fn an_ask_is_read_whatever_its_content_type() {
    let answered = post("embed", "text/plain", br#"{"text":"ab"}"#.to_vec()).await;

    assert_eq!(
        (answered.status, answered.text()),
        (200, "[1.0,1.0]".to_owned())
    );
}

#[tokio::test]
async fn an_empty_body_is_the_default_ask() {
    let answered = post("embed_batch", "application/json", Vec::new()).await;

    assert_eq!((answered.status, answered.text()), (200, "[]".to_owned()));
}

#[tokio::test]
async fn an_unreadable_ask_is_a_422() {
    let answered = post("embed", "application/json", b"[1, 2".to_vec()).await;

    assert_eq!(answered.status, 422);
}

#[tokio::test]
async fn an_ask_over_the_methods_limit_is_a_413() {
    let text = "a".repeat(3 * 1024 * 1024);

    let ask = Request::post("/_port/embedder/embed")
        .body(Body::from(format!(r#"{{"text":"{text}"}}"#)))
        .unwrap();

    let answered = support::stated(embedder::provide(Embedder))
        .oneshot(ask)
        .await
        .unwrap();

    assert_eq!(answered.status(), StatusCode::PAYLOAD_TOO_LARGE);
}
