use axum::Router;
use axum::extract::Json as Body;
use axum::http::HeaderMap;
use axum::routing::post;
use serde_json::json;

use super::*;

use crate::test_serve::{blocking, serve};
use crate::testing;

const POINT: &str = "tv.kroma.indexer/engine";

fn title_of(body: &serde_json::Value) -> anyhow::Result<String> {
    let title = body["title"].as_str().map(str::to_string);
    title.ok_or_else(|| anyhow::anyhow!("no title").context("could not search"))
}

fn engine() -> Router {
    Router::new()
        .route(
            "/_port/tv.kroma.indexer/engine/search",
            post(|Body(body): Body<serde_json::Value>| port_reply(move || title_of(&body))),
        )
        .route(
            "/_port/bearer",
            post(|headers: HeaderMap| async move {
                Json(headers["authorization"].to_str().unwrap().to_string())
            }),
        )
}

fn offline() -> Resolver {
    Arc::new(|| None)
}

#[test]
fn call_errors_when_nothing_contributes_the_point() {
    let err =
        call::<_, serde_json::Value>(&offline(), "any/path", &serde_json::json!({})).unwrap_err();
    assert!(err.to_string().contains("no module contributes this point"));
}

#[test]
fn call_raw_errors_when_nothing_contributes_the_point() {
    let err = call_raw::<_, serde_json::Value>(&offline(), "any/path", &serde_json::json!({}))
        .unwrap_err();
    assert!(err.to_string().contains("no module contributes this point"));
}

#[test]
fn service_resolves_a_concrete_type() {
    struct Manager(u32);
    let host = testing::StubHost::new().with_service(Arc::new(Manager(42)));
    let got = service::<Manager>(&host).expect("service resolves");
    assert_eq!(got.0, 42);

    struct Other;
    assert!(service::<Other>(&host).is_none());
}

#[tokio::test]
async fn a_point_method_answers_with_what_its_provider_returned() {
    let provider = serve(engine(), ()).await;

    let answered: anyhow::Result<String> =
        blocking(move || call_point(&provider, POINT, "search", &json!({ "title": "Dune" }))).await;

    assert_eq!(answered.unwrap(), "Dune");
}

#[tokio::test]
async fn a_provider_that_failed_says_why_with_every_cause() {
    let provider = serve(engine(), ()).await;

    let answered: anyhow::Result<String> =
        blocking(move || call_point(&provider, POINT, "search", &json!({}))).await;

    assert_eq!(
        answered.unwrap_err().to_string(),
        "could not search: no title"
    );
}

#[tokio::test]
async fn a_provider_is_called_with_the_token_it_was_resolved_with() {
    let provider = serve(engine(), ()).await;

    let answered: anyhow::Result<String> =
        blocking(move || call_raw(&provider, "bearer", &json!({}))).await;

    assert_eq!(answered.unwrap(), "Bearer test-token");
}

#[tokio::test]
async fn a_method_the_provider_does_not_serve_is_an_error() {
    let provider = serve(engine(), ()).await;

    let answered: anyhow::Result<String> =
        blocking(move || call_point(&provider, POINT, "forget", &json!({}))).await;

    assert!(answered.is_err());
}

#[tokio::test]
async fn a_provider_that_panicked_answers_an_error_rather_than_nothing() {
    let Json(answered) = port_reply::<()>(|| panic!("the provider panicked")).await;

    assert_eq!(answered.unwrap_err(), "the blocking task panicked");
}

fn endpoint(base: &str) -> Option<(String, String)> {
    Some((base.to_string(), "t".to_string()))
}

#[test]
fn a_point_resolves_to_the_instance_asked_for_and_to_the_first_when_none_is() {
    let host = testing::StubHost::new()
        .with_point(POINT, Some("jackett"), "http://a", "t")
        .with_point(POINT, Some("prowlarr"), "http://b", "t");
    let host: Arc<dyn HostCtx> = Arc::new(host);

    let first = point_resolver(Arc::clone(&host), POINT, None);
    let named = point_resolver(Arc::clone(&host), POINT, Some("prowlarr"));
    let missing = point_resolver(host, POINT, Some("torznab"));

    assert_eq!(first(), endpoint("http://a"));
    assert_eq!(named(), endpoint("http://b"));
    assert_eq!(missing(), None);
}

#[test]
fn a_point_resolver_finds_a_provider_that_arrived_after_it() {
    let host = testing::StubHost::new();
    let resolver = point_resolver(Arc::new(host.clone()), POINT, None);
    let before = resolver();

    let _installed = host.with_point(POINT, None, "http://a", "t");

    assert_eq!(before, None);
    assert_eq!(resolver(), endpoint("http://a"));
}

#[test]
fn a_pinned_resolver_keeps_the_provider_it_found() {
    let host = testing::StubHost::new().with_point(POINT, Some("jackett"), "http://a", "t");

    let pinned = pinned_resolver(&host, POINT, Some("jackett")).unwrap();
    let missing = pinned_resolver(&host, POINT, Some("prowlarr"));

    assert_eq!(pinned(), endpoint("http://a"));
    assert!(missing.is_none());
}
