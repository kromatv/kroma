//! Driving one request through the router under test, in-process.

use std::future::Future;
use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::body::Body;
use axum::extract::ConnectInfo;
use axum::http::{Request, StatusCode};
use serde_json::Value;
use tower::ServiceExt;

use super::TestApp;

const LOOPBACK_PEER: std::net::SocketAddr =
    std::net::SocketAddr::new(std::net::IpAddr::V4(std::net::Ipv4Addr::LOCALHOST), 40000);

fn build_request(
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<String>,
) -> Request<Body> {
    build_request_from(LOOPBACK_PEER, method, uri, token, body)
}

fn build_request_from(
    peer: std::net::SocketAddr,
    method: &str,
    uri: &str,
    token: Option<&str>,
    body: Option<String>,
) -> Request<Body> {
    let mut builder = Request::builder().method(method).uri(uri);
    if let Some(t) = token {
        builder = builder.header("authorization", format!("Bearer {t}"));
    }
    let body = match body {
        Some(json) => {
            builder = builder.header("content-type", "application/json");
            Body::from(json)
        }
        None => Body::empty(),
    };
    let mut req = builder.body(body).expect("build request");
    req.extensions_mut().insert(ConnectInfo(peer));
    req
}

/// Drive one request against the router and return `(status, headers, parsed-json)`.
/// A non-JSON or empty body (204, `text/plain` logs) parses to [`Value::Null`].
pub async fn raw(
    app: &Router,
    method: &str,
    uri: &str,
    token: Option<&str>,
    json: Option<Value>,
    headers: &[(&str, &str)],
) -> (StatusCode, axum::http::HeaderMap, Value) {
    let body = json.map(|v| v.to_string());
    drive(app, build_request(method, uri, token, body), headers).await
}

/// A `GET` like [`raw`]'s, but arriving from `peer` rather than from loopback,
/// which is what a client on the network, or a proxy nobody named, looks like.
pub async fn get_from(
    app: &Router,
    peer: std::net::SocketAddr,
    uri: &str,
    token: Option<&str>,
    headers: &[(&str, &str)],
) -> (StatusCode, axum::http::HeaderMap, Value) {
    drive(
        app,
        build_request_from(peer, "GET", uri, token, None),
        headers,
    )
    .await
}

/// A request with a JSON body, like [`raw`]'s, but arriving from `peer`.
pub async fn send_from(
    app: &Router,
    peer: std::net::SocketAddr,
    request: (&str, &str),
    token: Option<&str>,
    json: Option<Value>,
) -> (StatusCode, Value) {
    let (method, uri) = request;
    let body = json.map(|v| v.to_string());
    let req = build_request_from(peer, method, uri, token, body);
    let (status, _headers, value) = drive(app, req, &[]).await;
    (status, value)
}

/// A request like [`raw`]'s, but arriving from `peer` rather than from loopback.
pub async fn raw_from(
    app: &Router,
    peer: std::net::SocketAddr,
    request: (&str, &str),
    json: Option<Value>,
    headers: &[(&str, &str)],
) -> (StatusCode, Value) {
    let (method, uri) = request;
    let req = build_request_from(peer, method, uri, None, json.map(|v| v.to_string()));
    let (status, _headers, value) = drive(app, req, headers).await;
    (status, value)
}

fn with_headers(mut req: Request<Body>, headers: &[(&str, &str)]) -> Request<Body> {
    use axum::http::{HeaderName, HeaderValue};
    for (k, v) in headers {
        req.headers_mut().insert(
            HeaderName::from_bytes(k.as_bytes()).expect("header name"),
            HeaderValue::from_str(v).expect("header value"),
        );
    }
    req
}

/// A `GET` like [`raw`]'s, answered with the body's bytes as they arrived,
/// compressed or not.
pub async fn fetch(
    app: &Router,
    uri: &str,
    token: Option<&str>,
    headers: &[(&str, &str)],
) -> (StatusCode, axum::http::HeaderMap, axum::body::Bytes) {
    let resp = opened(app, uri, token, headers).await;
    let status = resp.status();
    let out_headers = resp.headers().clone();
    let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
        .await
        .expect("read body");
    (status, out_headers, bytes)
}

/// A `GET` like [`fetch`]'s, answered as soon as its headers are, with the body
/// still to read.
pub async fn opened(
    app: &Router,
    uri: &str,
    token: Option<&str>,
    headers: &[(&str, &str)],
) -> axum::response::Response {
    let req = with_headers(build_request("GET", uri, token, None), headers);
    app.clone().oneshot(req).await.expect("router response")
}

async fn drive(
    app: &Router,
    req: Request<Body>,
    headers: &[(&str, &str)],
) -> (StatusCode, axum::http::HeaderMap, Value) {
    let req = with_headers(req, headers);
    let resp = app.clone().oneshot(req).await.expect("router response");
    let status = resp.status();
    let out_headers = resp.headers().clone();
    let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
        .await
        .expect("read body");
    let value = if bytes.is_empty() {
        Value::Null
    } else {
        serde_json::from_slice(&bytes).unwrap_or(Value::Null)
    };
    (status, out_headers, value)
}

/// Drive one request against the router and return `(status, parsed-json)`. A
/// non-JSON or empty body (204, `text/plain` logs) parses to [`Value::Null`].
pub async fn send(
    app: &Router,
    method: &str,
    uri: &str,
    token: Option<&str>,
    json: Option<Value>,
) -> (StatusCode, Value) {
    let (status, _headers, value) = raw(app, method, uri, token, json, &[]).await;
    (status, value)
}

/// `GET` convenience over [`send`].
pub async fn get(app: &Router, uri: &str, token: Option<&str>) -> (StatusCode, Value) {
    send(app, "GET", uri, token, None).await
}

/// Someone asking the app: an account by its session, a module, or nobody. Each
/// question answers like [`send`].
pub struct Client<'a> {
    app: &'a Router,
    token: Option<&'a str>,
}

impl TestApp {
    /// Asks, then waits for what the answer left running behind it.
    pub async fn settled<T>(&self, asking: impl Future<Output = T>) -> T {
        let held = Arc::strong_count(&self.state);
        let answer = asking.await;
        while Arc::strong_count(&self.state) > held {
            tokio::time::sleep(Duration::from_millis(5)).await;
        }
        answer
    }

    pub fn owner(&self) -> Client<'_> {
        self.signed_in(&self.token)
    }

    pub fn signed_in<'a>(&'a self, token: &'a str) -> Client<'a> {
        Client {
            app: &self.app,
            token: Some(token),
        }
    }

    pub fn signed_out(&self) -> Client<'_> {
        Client {
            app: &self.app,
            token: None,
        }
    }

    /// A module calling back on the core's own socket, by its token.
    pub fn module<'a>(&'a self, token: &'a str) -> Client<'a> {
        Client {
            app: &self.seam,
            token: Some(token),
        }
    }
}

impl Client<'_> {
    pub async fn get(&self, uri: &str) -> (StatusCode, Value) {
        self.send("GET", uri, None).await
    }

    /// A `GET` sent with `headers`, which answers with its own as well.
    pub async fn get_with(
        &self,
        uri: &str,
        headers: &[(&str, &str)],
    ) -> (StatusCode, axum::http::HeaderMap, Value) {
        raw(self.app, "GET", uri, self.token, None, headers).await
    }

    pub async fn post(&self, uri: &str, body: impl Into<Option<Value>>) -> (StatusCode, Value) {
        self.send("POST", uri, body).await
    }

    pub async fn put(&self, uri: &str, body: impl Into<Option<Value>>) -> (StatusCode, Value) {
        self.send("PUT", uri, body).await
    }

    pub async fn patch(&self, uri: &str, body: impl Into<Option<Value>>) -> (StatusCode, Value) {
        self.send("PATCH", uri, body).await
    }

    pub async fn delete(&self, uri: &str) -> (StatusCode, Value) {
        self.send("DELETE", uri, None).await
    }

    pub async fn send(
        &self,
        method: &str,
        uri: &str,
        body: impl Into<Option<Value>>,
    ) -> (StatusCode, Value) {
        send(self.app, method, uri, self.token, body.into()).await
    }

    /// Like [`send`](Self::send), for the handlers that answer `text/plain`.
    pub async fn text(
        &self,
        method: &str,
        uri: &str,
        body: impl Into<Option<Value>>,
    ) -> (StatusCode, String) {
        text(self.app, method, uri, self.token, body.into()).await
    }
}

/// Drive one request and return `(status, body as text)`, for the handlers that
/// answer `text/plain`, which [`send`] flattens to [`Value::Null`].
pub async fn text(
    app: &Router,
    method: &str,
    uri: &str,
    token: Option<&str>,
    json: Option<Value>,
) -> (StatusCode, String) {
    let req = build_request(method, uri, token, json.map(|v| v.to_string()));
    let resp = app.clone().oneshot(req).await.expect("router response");
    let status = resp.status();
    let bytes = axum::body::to_bytes(resp.into_body(), usize::MAX)
        .await
        .expect("read body");
    (status, String::from_utf8_lossy(&bytes).into_owned())
}

/// `POST` raw bytes as the whole body, the way a file upload arrives, as the
/// session `token`. Returns the status alone.
pub async fn upload(app: &Router, uri: &str, token: &str, bytes: Vec<u8>) -> StatusCode {
    let mut req = Request::builder()
        .method("POST")
        .uri(uri)
        .header("authorization", format!("Bearer {token}"))
        .body(Body::from(bytes))
        .expect("build request");
    req.extensions_mut().insert(ConnectInfo(LOOPBACK_PEER));
    app.clone()
        .oneshot(req)
        .await
        .expect("router response")
        .status()
}
