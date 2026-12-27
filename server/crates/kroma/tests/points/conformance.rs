use std::sync::{Arc, Mutex};

use axum::Json;
use axum::http::{StatusCode, header};
use axum::routing::post;
use kroma::Router;
use kroma::point::Routes;
use kroma::points::{DiscoverAsk, EmbedderMeta, embedder, importer, trailer};
use kroma::testing::{Report, conformance};
use serde_json::{Value, json};

use crate::support::{self, Embedder};

async fn meta_answering(answer: Value) -> Report {
    let route = move || {
        let answer = answer.clone();
        async move { Json(answer) }
    };
    let routes = Router::new().route("/_port/embedder/meta", post(route));
    conformance::<embedder::Point>(support::stated(routes)).await
}

fn of<'a>(method: &str, findings: Vec<&'a str>) -> Vec<&'a str> {
    findings
        .into_iter()
        .filter(|found| found.starts_with(&format!("{method}:")))
        .collect()
}

#[tokio::test]
async fn a_provider_built_from_the_contract_conforms() {
    let app = support::stated(embedder::provide(Embedder));

    let report = conformance::<embedder::Point>(app).await;

    report.assert();
}

#[tokio::test]
async fn a_provider_answering_only_part_of_a_point_is_told_which_methods_are_missing() {
    let routes = Routes::<embedder::Point>::default()
        .answer::<embedder::method::Meta, _, _>(|_ctx, _ask| async { Ok(EmbedderMeta::default()) })
        .into_router();

    let report = conformance::<embedder::Point>(support::stated(routes)).await;

    assert_eq!(
        report.failures(),
        [
            "embed: is not mounted (404)",
            "embed_batch: is not mounted (404)"
        ]
    );
}

#[tokio::test]
async fn a_key_the_contract_lacks_fails_and_a_field_left_out_warns() {
    let report = meta_answering(json!({ "dims": 3, "relevance_floor": 0.5 })).await;

    assert_eq!(
        of("meta", report.failures()),
        ["meta: answers `/dims`, which the contract lacks"]
    );
    assert_eq!(of("meta", report.warnings()), ["meta: leaves out `/dim`"]);
}

#[tokio::test]
async fn an_answer_the_contract_cannot_read_fails() {
    let report = meta_answering(json!({ "dim": "three" })).await;

    assert!(
        of("meta", report.failures())[0].starts_with("meta: answers what the contract cannot read")
    );
}

#[tokio::test]
async fn a_hand_written_route_that_refuses_an_empty_object_fails() {
    #[derive(serde::Deserialize)]
    struct Strict {
        #[allow(dead_code)]
        text: String,
    }
    let route = |Json(_): Json<Strict>| async { Json(vec![0.5_f32]) };
    let routes = Router::new().route("/_port/embedder/embed", post(route));

    let report = conformance::<embedder::Point>(support::stated(routes)).await;

    assert!(
        of("embed", report.failures())[0].starts_with("embed: refuses `{}` with 422"),
        "{report:?}"
    );
    assert_eq!(
        of("embed", report.warnings()),
        ["embed: refuses an empty body with 400"]
    );
}

#[tokio::test]
async fn an_answer_outside_its_envelope_fails() {
    let routes = Routes::<importer::Point>::new().into_router().route(
        "/_port/importer/forget",
        post(|| async { Json(json!({ "ok": true })) }),
    );

    let report = conformance::<importer::Point>(support::stated(routes)).await;

    assert!(
        report.failures().contains(
            &r#"forget: answers {"ok":true}, which is neither {"Ok": …} nor {"Err": text}"#
        )
    );
}

#[tokio::test]
async fn an_answer_that_is_neither_json_nor_bytes_fails_in_each_envelope() {
    let garbled = |point, method| {
        Router::new().route(
            &format!("/_port/{point}/{method}"),
            post(|| async { "text" }),
        )
    };

    let trailers = garbled("trailer", "fetch").merge(garbled("trailer", "read"));
    let trailers = conformance::<trailer::Point>(support::stated(trailers)).await;
    let embedder = garbled("embedder", "meta");
    let embedder = conformance::<embedder::Point>(support::stated(embedder)).await;

    assert!(of("fetch", trailers.failures())[0].starts_with("fetch: answers no JSON"));
    assert!(of("meta", embedder.failures())[0].starts_with("meta: answers no JSON"));
    assert_eq!(
        of("read", trailers.failures()),
        [r#"read: answers 200 "text", outside the Bytes envelope"#]
    );
}

#[tokio::test]
async fn a_method_that_drops_the_call_cannot_be_reached() {
    let drops = |body: String| async move {
        assert!(body == "{}", "hung up");
        Json(json!({ "Err": "nothing to forget" }))
    };
    let routes = Router::new()
        .route("/_port/importer/forget", post(drops))
        .route(
            "/_port/importer/unlock",
            post(|| async { panic!("hung up") as () }),
        );

    let report = conformance::<importer::Point>(support::stated(routes)).await;

    assert!(of("forget", report.failures())[0].starts_with("forget: cannot be reached"));
    assert!(of("unlock", report.failures())[0].starts_with("unlock: cannot be reached"));
}

#[tokio::test]
async fn an_ask_given_to_the_run_replaces_the_contracts_examples() {
    let asked = Arc::new(Mutex::new(Vec::new()));
    let seen = asked.clone();
    let route = move |body: String| async move {
        seen.lock().unwrap().push(body);
        Json(json!({ "Ok": { "servers": [] } }))
    };
    let routes = Router::new().route("/_port/importer/discover", post(route));
    let ask = DiscoverAsk { wait_ms: Some(0) };

    let report = conformance::<importer::Point>(support::stated(routes))
        .with_ask::<importer::method::Discover>(ask)
        .await;

    let asked = asked.lock().unwrap();
    assert!(of("discover", report.failures()).is_empty(), "{report:?}");
    assert!(asked.iter().any(|body| body.contains(r#""waitMs":0"#)));
    assert!(!asked.iter().any(|body| body.contains("1500")), "{asked:?}");
}

#[tokio::test]
async fn a_bytes_method_answering_bytes_or_a_404_with_a_reason_conforms() {
    let bytes = Router::new().route(
        "/_port/trailer/read",
        post(|| async { ([(header::CONTENT_TYPE, "application/octet-stream")], "ftyp") }),
    );
    let missing = Router::new().route(
        "/_port/trailer/read",
        post(|| async { (StatusCode::NOT_FOUND, "never fetched") }),
    );

    for routes in [bytes, missing] {
        let report = conformance::<trailer::Point>(support::stated(routes)).await;

        assert!(of("read", report.failures()).is_empty(), "{report:?}");
    }
}

#[tokio::test]
#[should_panic(expected = "embedder does not conform:\n  embed: is not mounted (404)")]
async fn a_run_with_failures_panics_with_each_of_them() {
    let report = meta_answering(json!({ "relevance_floor": 0.5 })).await;

    report.assert();
}
