use kroma::axum::routing::post;
use kroma::axum::{Json, Router};
use kroma::db::testing::temp_pool;
use kroma::testing::{serve, StubHost, TestApp};
use serde_json::{json, Value};

use super::*;
use crate::points::torrents::grab;
use crate::AcquisitionModule;

fn app(host: StubHost) -> TestApp {
    TestApp::with_host(AcquisitionModule, host).signed_in(User::fixture().with(Permission::RequestsManage))
}

fn bare() -> TestApp {
    app(StubHost::with_core(temp_pool("acq-manual")))
}

async fn engine() -> StubHost {
    let ledger = Router::new()
        .route(
            "/_port/tv.kroma.torrents/grab/grab",
            post(|Json(spec): Json<Value>| async move {
                Json(json!({ "Ok": { "id": "d1", "release_title": spec["release_title"] } }))
            }),
        )
        .route(
            "/_port/tv.kroma.torrents/grab/list-files",
            post(|| async {
                Json(json!({ "Ok": [
                    { "index": 0, "path": "Show.S01E01.mkv", "size_bytes": 900_000_000 },
                    { "index": 1, "path": "Show.S01E02.mkv", "size_bytes": 900_000_000 },
                ] }))
            }),
        );
    let resolve = serve(ledger, ()).await;
    let (base, token) = resolve().expect("the fake engine is up");
    StubHost::with_core(temp_pool("acq-manual")).with_point(grab::POINT, None, &base, &token)
}

fn add_body(kind: &str) -> ManualAddBody {
    ManualAddBody {
        magnet_or_url: " magnet:?xt=urn:btih:AB&dn=Show.S01E01 ".into(),
        protocol: None,
        release_title: None,
        kind: kind.into(),
        title: Some("  ".into()),
        year: None,
        season: Some(1),
        episode: Some(1),
        tmdb_id: None,
        only_files: Some(Vec::new()),
        details_url: Some(" https://t/1 ".into()),
    }
}

#[tokio::test]
async fn a_viewer_cannot_search_analyze_or_add() {
    let app = bare().signed_in(User::fixture());

    for path in ["/acquisition/search", "/acquisition/analyze", "/acquisition/add"] {
        app.post(path, json!({ "query": "dune", "magnetOrUrl": "x", "kind": "movie" }))
            .await
            .expect(403);
    }
}

#[tokio::test]
async fn a_free_search_with_no_indexer_installed_says_so() {
    let answered = bare()
        .post("/acquisition/search", json!({ "query": "dune" }))
        .await
        .expect(400);

    let error: Value = answered.json();
    assert!(error["error"].as_str().unwrap().contains("tv.kroma.indexer/db"), "{error}");
}

#[tokio::test]
async fn an_analysis_or_an_add_needs_a_link() {
    let app = bare();

    let analysed: Value = app
        .post("/acquisition/analyze", json!({ "magnetOrUrl": "  " }))
        .await
        .expect(400)
        .json();
    let added: Value = app
        .post("/acquisition/add", json!({ "magnetOrUrl": "", "kind": "movie" }))
        .await
        .expect(400)
        .json();

    assert_eq!(analysed["error"], "a magnet or .torrent URL is required");
    assert_eq!(added["error"], "a magnet or .torrent URL is required");
}

#[tokio::test]
async fn an_analysis_lists_each_file_with_the_episode_it_holds() {
    let app = app(engine().await);

    let analysis: Value = app
        .post("/acquisition/analyze", json!({ "magnetOrUrl": "magnet:?xt=1" }))
        .await
        .expect(200)
        .json();

    assert_eq!(analysis["files"][1]["episode"], 2);
    assert_eq!(analysis["files"][1]["index"], 1);
}

#[tokio::test]
async fn an_added_link_is_queued_and_its_download_named() {
    let app = app(engine().await);

    let queued: Value = app
        .post("/acquisition/add", json!({ "magnetOrUrl": "magnet:?xt=1&dn=Dune.2021", "kind": "movie" }))
        .await
        .expect(200)
        .json();

    assert_eq!(queued, json!({ "id": "d1" }));
}

#[tokio::test]
async fn an_add_of_a_kind_nobody_imports_is_refused() {
    let added: Value = bare()
        .post("/acquisition/add", json!({ "magnetOrUrl": "magnet:?xt=1", "kind": "album" }))
        .await
        .expect(400)
        .json();

    assert_eq!(added["error"], "kind must be movie, episode or season");
}

#[test]
fn an_add_trims_what_it_was_given_and_drops_what_is_empty() {
    let spec = add_spec(add_body("episode")).unwrap();

    assert_eq!(spec.magnet_or_url, "magnet:?xt=urn:btih:AB&dn=Show.S01E01");
    assert_eq!(spec.release_title, "Show.S01E01");
    assert_eq!(spec.title, None);
    assert_eq!(spec.episodes, Some(vec![1]));
    assert_eq!(spec.only_files, None);
    assert_eq!(spec.details_url.as_deref(), Some("https://t/1"));
}

#[test]
fn a_release_name_sent_with_the_link_names_the_download() {
    let name = release_title_of(
        Some("Kroma.Test.2026.1080p.WEB-DL.x264-GRP"),
        "https://indexer.example/42.nzb",
        Some("Kroma Test"),
    );

    assert_eq!(name, "Kroma.Test.2026.1080p.WEB-DL.x264-GRP");
}

#[test]
fn a_magnet_names_the_download_when_nothing_else_does() {
    let name = release_title_of(
        None,
        "magnet:?xt=urn:btih:AB&dn=The.Matrix.1999",
        Some("The Matrix"),
    );

    assert_eq!(name, "The.Matrix.1999");
}

#[test]
fn a_link_with_no_name_falls_back_to_the_title() {
    assert_eq!(
        release_title_of(Some("  "), "https://indexer.example/42.nzb", Some("Kroma Test")),
        "Kroma Test"
    );
    assert_eq!(
        release_title_of(None, "https://indexer.example/42.nzb", None),
        "manual"
    );
}
