//! A JSON request the core makes, on a viewer's behalf, to one of a running
//! module's own routes.

use std::time::Duration;

use anyhow::Context;
use axum::http::{HeaderMap, Method};
use serde::Serialize;
use serde::de::DeserializeOwned;

use crate::Endpoint;
use crate::proxy::forwarded;

const CALL_TIMEOUT: Duration = Duration::from_secs(10);
const MAX_ANSWER_BYTES: usize = 64 * 1024;

/// One POST to a module-local `path`, carrying the viewer's `headers`.
pub struct JsonPost<'a, B> {
    pub path: &'a str,
    pub headers: &'a HeaderMap,
    pub body: &'a B,
}

/// Sends `post` to the module answering at `endpoint`, its headers filtered as
/// the reverse proxy filters them, and reads the module's JSON answer. An
/// answer that is not a success, takes more than 10 s, runs past 64 KiB or is
/// not a `T` is an error.
pub async fn post_json<B: Serialize, T: DeserializeOwned>(
    endpoint: &Endpoint,
    post: JsonPost<'_, B>,
) -> anyhow::Result<T> {
    let request = forwarded(endpoint, (Method::POST, post.path), post.headers)
        .context("no client reaches this module")?;
    let answer = request
        .timeout(CALL_TIMEOUT)
        .json(post.body)
        .send()
        .await?
        .error_for_status()?;
    let bytes = bounded(answer).await?;
    serde_json::from_slice(&bytes).context("the module's answer is not the JSON asked for")
}

async fn bounded(mut answer: reqwest::Response) -> anyhow::Result<Vec<u8>> {
    let mut bytes = Vec::new();
    while let Some(chunk) = answer.chunk().await? {
        anyhow::ensure!(
            bytes.len() + chunk.len() <= MAX_ANSWER_BYTES,
            "the module answered more than {MAX_ANSWER_BYTES} bytes"
        );
        bytes.extend_from_slice(&chunk);
    }
    Ok(bytes)
}

#[cfg(all(test, unix))]
mod tests {
    use axum::routing::post;
    use axum::{Json, Router};
    use serde_json::{Value, json};

    use super::*;
    use crate::testing::serve_on;

    fn echoing() -> Router {
        Router::new().route(
            "/echo",
            post(|headers: HeaderMap, Json(body): Json<Value>| async move {
                let bearer = headers["authorization"].to_str().unwrap().to_string();
                let hop = headers.get("keep-alive").is_some();
                Json(json!({ "bearer": bearer, "hop": hop, "body": body }))
            }),
        )
    }

    async fn post_to(endpoint: &Endpoint, path: &str) -> anyhow::Result<Value> {
        let mut headers = HeaderMap::new();
        headers.insert("authorization", "Bearer viewer".parse().unwrap());
        headers.insert("keep-alive", "timeout=5".parse().unwrap());
        let body = json!({ "id": "m1" });
        post_json(
            endpoint,
            JsonPost {
                path,
                headers: &headers,
                body: &body,
            },
        )
        .await
    }

    #[tokio::test]
    async fn the_module_gets_the_body_and_the_viewer_headers_but_the_hop_by_hop_ones() {
        let dir = kroma_testing::temp_dir("post-json-echo");
        let endpoint = serve_on(echoing(), &dir.path().join("m.sock"));

        let answer = post_to(&endpoint, "/echo").await.unwrap();

        assert_eq!(
            answer,
            json!({ "bearer": "Bearer viewer", "hop": false, "body": { "id": "m1" } })
        );
    }

    #[tokio::test]
    async fn an_answer_that_is_not_a_success_is_an_error() {
        let dir = kroma_testing::temp_dir("post-json-missing");
        let endpoint = serve_on(echoing(), &dir.path().join("m.sock"));

        let answer = post_to(&endpoint, "/missing").await;

        assert!(answer.is_err());
    }

    #[tokio::test]
    async fn an_answer_past_the_bound_is_an_error() {
        let dir = kroma_testing::temp_dir("post-json-large");
        let large = Router::new().route(
            "/large",
            post(|| async { "x".repeat(MAX_ANSWER_BYTES + 1) }),
        );
        let endpoint = serve_on(large, &dir.path().join("m.sock"));

        let answer = post_to(&endpoint, "/large").await;

        assert!(answer.is_err());
    }

    #[tokio::test]
    async fn an_answer_that_is_not_json_is_an_error() {
        let dir = kroma_testing::temp_dir("post-json-text");
        let text = Router::new().route("/text", post(|| async { "done" }));
        let endpoint = serve_on(text, &dir.path().join("m.sock"));

        let answer = post_to(&endpoint, "/text").await;

        assert!(answer.is_err());
    }

    #[tokio::test]
    async fn a_module_whose_socket_is_gone_is_an_error() {
        let dir = kroma_testing::temp_dir("post-json-gone");
        let endpoint = Endpoint {
            socket: dir.path().join("gone.sock"),
        };

        let answer = post_to(&endpoint, "/echo").await;

        assert!(answer.is_err());
    }
}
