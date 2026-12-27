use kroma::axum::body::Body;
use kroma::axum::http::{Request, StatusCode};
use kroma::testing::StubHost as DbHost;
use serde_json::json;
use tower::ServiceExt as _;

use super::*;

fn host_with(rows: &[(&str, &str, bool, i32)]) -> DbHost {
    let pool = kroma::db::testing::temp_pool("indexer-port");
    {
        let conn = pool.get().unwrap();
        kroma::db::apply_migrations(&conn, crate::db::MIGRATIONS).unwrap();
    }
    for (id, kind, enabled, priority) in rows {
        let mut row = crate::db::IndexerRow {
            id: (*id).into(),
            name: id.to_uppercase(),
            url: format!("http://{id}.example/api"),
            api_key: "SECRET".into(),
            categories: vec![2000],
            enabled: *enabled,
            priority: *priority,
            kind: (*kind).into(),
            definition_id: Some("def".into()),
            settings: "{}".into(),
            ..crate::db::IndexerRow::default()
        };
        if *kind != crate::admin::KIND_BUILTIN {
            row.definition_id = None;
        }
        crate::db::insert_indexer(&pool, &row).unwrap();
    }
    DbHost::with_store((*pool).clone())
}

fn stated(host: DbHost) -> kroma::axum::Router {
    routes().with_state(Host::from(kroma::testing::ctx(host)))
}

async fn call(
    host: DbHost,
    path: &str,
    body: serde_json::Value,
) -> (StatusCode, serde_json::Value) {
    let req = Request::builder()
        .method("POST")
        .uri(path)
        .header("content-type", "application/json")
        .body(Body::from(body.to_string()))
        .unwrap();
    let resp = stated(host).oneshot(req).await.unwrap();
    let status = resp.status();
    let bytes = kroma::axum::body::to_bytes(resp.into_body(), usize::MAX)
        .await
        .unwrap();
    (
        status,
        serde_json::from_slice(&bytes).unwrap_or(serde_json::Value::Null),
    )
}

#[kroma::test]
async fn the_list_answers_every_row_and_the_enabled_one_only_the_live_ones() {
    let host = host_with(&[("a", "torznab", true, 30), ("b", "torznab", false, 10)]);

    let (status, all) = call(host.clone(), "/_port/tv.kroma.indexer/db/list", json!({})).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(all["Ok"].as_array().unwrap().len(), 2);

    let (_, live) = call(host, "/_port/tv.kroma.indexer/db/enabled", json!({})).await;
    let live = live["Ok"].as_array().unwrap();
    assert_eq!(live.len(), 1);
    assert_eq!(live[0]["id"], "a");
}

// A consumer must never receive an indexer's credentials.
#[kroma::test]
async fn no_answer_carries_the_url_or_the_api_key() {
    let host = host_with(&[("a", "torznab", true, 30)]);

    let (_, all) = call(host.clone(), "/_port/tv.kroma.indexer/db/list", json!({})).await;
    let (_, one) = call(host, "/_port/tv.kroma.indexer/db/get", json!({ "id": "a" })).await;

    for answer in [&all, &one] {
        let text = answer.to_string();
        assert!(!text.contains("SECRET"), "an api key crossed: {text}");
        assert!(!text.contains("a.example"), "a base url crossed: {text}");
    }
    assert_eq!(one["Ok"]["id"], "a");
    assert_eq!(one["Ok"]["priority"], 30);
}

#[kroma::test]
async fn getting_an_indexer_that_is_gone_is_null_rather_than_an_error() {
    let host = host_with(&[("a", "torznab", true, 30)]);

    let (status, answer) = call(
        host,
        "/_port/tv.kroma.indexer/db/get",
        json!({ "id": "ghost" }),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert!(answer["Ok"].is_null(), "{answer}");
}

#[kroma::test]
async fn a_noted_result_lands_on_the_row_the_admin_reads() {
    let host = host_with(&[("a", "torznab", true, 30)]);

    let (_, noted) = call(
        host.clone(),
        "/_port/tv.kroma.indexer/db/note-result",
        json!({ "id": "a", "ok": false, "error": "timeout", "now_ms": 4242 }),
    )
    .await;
    assert!(noted["Ok"].is_null(), "{noted}");

    let (_, again) = call(
        host.clone(),
        "/_port/tv.kroma.indexer/db/note-result",
        json!({ "id": "a", "ok": true, "now_ms": 4343 }),
    )
    .await;
    assert!(again["Err"].is_null(), "{again}");
}

#[kroma::test]
async fn a_search_for_an_indexer_that_is_gone_says_which_id() {
    let host = host_with(&[]);

    let (status, answer) = call(
        host,
        "/_port/tv.kroma.indexer/search/search",
        json!({
            "indexer_id": "ghost",
            "query": { "Movie": { "tmdb_id": null, "imdb_id": null, "title": "T", "year": null } },
        }),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    let err = answer["Err"].as_str().expect("an Err envelope");
    assert!(err.contains("ghost"), "{err}");
}

#[kroma::test]
async fn an_episode_search_never_asks_an_indexer_that_holds_only_films() {
    let host = host_with(&[("films", "torznab", true, 30)]);

    let (status, answer) = call(
        host,
        "/_port/tv.kroma.indexer/search/search",
        json!({
            "indexer_id": "films",
            "query": { "Episode": { "tmdb_id": null, "title": "Severance", "season": 2, "episode": 7 } },
        }),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer["Ok"]["releases"], json!([]));
    assert_eq!(answer["Ok"]["errors"], json!([]));
}

#[kroma::test]
async fn a_search_reads_the_categories_asked_for_rather_than_the_ones_of_the_indexer() {
    let search = |categories: [u32; 1]| {
        let film =
            json!({ "Movie": { "tmdb_id": null, "imdb_id": null, "title": "T", "year": null } });
        let ask = json!({ "indexer_id": "films", "query": film, "categories": categories });
        let host = host_with(&[("films", "torznab", true, 30)]);
        call(host, "/_port/tv.kroma.indexer/search/search", ask)
    };

    let (_, episodes) = search([5000]).await;
    let (_, films) = search([2000]).await;

    assert_eq!(episodes["Ok"]["releases"], json!([]));
    assert_eq!(
        films["Err"],
        "no module answers tv.kroma.indexer/engine as torznab"
    );
}

#[kroma::test]
async fn a_magnet_resolves_without_touching_a_session() {
    let host = host_with(&[("a", "torznab", true, 30)]);

    let (_, answer) = call(
        host,
        "/_port/tv.kroma.indexer/search/resolve-download",
        json!({
            "indexer_id": "a",
            "title": "Some.Release",
            "magnet_or_url": "magnet:?xt=urn:btih:AB",
        }),
    )
    .await;

    assert_eq!(answer["Ok"]["Magnet"], "magnet:?xt=urn:btih:AB");
}

#[kroma::test]
async fn fetching_for_a_non_builtin_indexer_is_null_not_an_error() {
    let host = host_with(&[("a", "torznab", true, 30)]);

    let (_, answer) = call(
        host,
        "/_port/tv.kroma.indexer/torrent-fetch/fetch",
        json!({ "indexer_id": "a", "url": "http://x/f.torrent" }),
    )
    .await;

    assert!(answer["Ok"].is_null(), "{answer}");
}

#[kroma::test]
async fn a_body_missing_a_key_is_read_with_its_default() {
    let host = host_with(&[]);

    let (status, got) = call(host.clone(), "/_port/tv.kroma.indexer/db/get", json!({})).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(got, json!({ "Ok": null }));

    let (status, searched) = call(
        host,
        "/_port/tv.kroma.indexer/search/search",
        json!({ "indexer_id": "a" }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(searched, json!({ "Err": "no indexer with id a" }));
}

#[kroma::test]
async fn the_builtin_engine_refuses_inside_the_envelope() {
    let (status, answer) = call(
        host_with(&[]),
        "/_port/tv.kroma.indexer/engine/search",
        json!({}),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(answer, json!({ "Err": BUILTIN_IN_PROCESS }));
}

mod conformance;
