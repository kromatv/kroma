use std::sync::{Arc, Mutex, mpsc};

use axum::http::StatusCode;
use serde_json::{Value, json};

use crate::api::test_support::{
    HeardCalls, TestApp, get, module_answering, seed_session, send, test_app,
};
use crate::model::{Category, Permission};

const MODULE: &str = "tv.kroma.finder";
const SEARCH: &str = "acquisition/search";
const GRAB: &str = "acquisition/grab";

fn finding(view: Value) -> (TestApp, HeardCalls) {
    let t = test_app();
    let answer = move |path: &str, _: &Value| match path {
        SEARCH => Some(json!({ "Ok": view })),
        GRAB => Some(json!({ "Ok": "download-1" })),
        _ => None,
    };
    let heard = module_answering(&t, (MODULE, "acquisition"), Arc::new(answer));
    (t, heard)
}

fn release(guid: &str, score: i64) -> Value {
    json!({ "guid": guid, "indexerId": "nyaa", "title": guid, "score": score, "grabbable": true })
}

fn asked(heard: &HeardCalls) -> Vec<(String, Value)> {
    let heard = heard.lock().unwrap();
    heard
        .iter()
        .map(|call| (call.path.clone(), call.body.clone()))
        .collect()
}

async fn post(t: &TestApp, uri: &str, body: Option<Value>) -> (StatusCode, Value) {
    send(&t.app, "POST", uri, Some(&t.token), body).await
}

#[tokio::test]
async fn with_no_module_to_find_releases_every_search_is_a_404() {
    let t = test_app();
    let grab = json!({ "guid": "g", "indexerId": "i" });

    let searched = get(&t.app, "/api/requests/r1/search", Some(&t.token))
        .await
        .0;
    let auto = post(&t, "/api/requests/r1/auto-search", None).await.0;
    let grabbed = post(&t, "/api/requests/r1/grab", Some(grab)).await.0;
    let all = post(&t, "/api/requests/search-missing", None).await.0;

    assert_eq!([searched, auto, grabbed, all], [StatusCode::NOT_FOUND; 4]);
}

#[tokio::test]
async fn a_member_who_only_asks_for_titles_cannot_search_for_releases() {
    let (t, heard) = finding(json!({}));
    let (_, member) = seed_session(&t.state, "ana@t.dev", "ana", &[Permission::RequestsCreate]);

    let (status, _) = get(&t.app, "/api/requests/r1/search", Some(&member)).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(asked(&heard), []);
}

#[tokio::test]
async fn a_search_is_narrowed_to_what_the_admin_pointed_at_and_its_view_comes_back() {
    let view = json!({ "releases": [release("a", 1)] });
    let (t, heard) = finding(view.clone());
    let uri = "/api/requests/r1/search?scope=episode&season=3&episode=7";

    let (status, body) = get(&t.app, uri, Some(&t.token)).await;

    assert_eq!((status, body), (StatusCode::OK, view));
    let scope = json!({ "kind": "episode", "season": 3, "episode": 7 });
    let ask = json!({ "request_id": "r1", "scope": scope });
    assert_eq!(asked(&heard), [(SEARCH.to_string(), ask)]);
}

#[tokio::test]
async fn a_search_whose_scope_names_no_season_asks_the_module_nothing() {
    let (t, heard) = finding(json!({}));

    let (status, body) = get(
        &t.app,
        "/api/requests/r1/search?scope=season",
        Some(&t.token),
    )
    .await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"], json!("a season scope needs a season"));
    assert_eq!(asked(&heard), []);
}

#[tokio::test]
async fn searching_a_title_grabs_the_best_release_it_found() {
    let releases = [release("Heat.1080p", 40), release("Heat.2160p", 90)];
    let (t, heard) = finding(json!({ "releases": releases }));

    let (status, body) = post(&t, "/api/requests/r1/auto-search", None).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, json!({ "grabbed": true, "title": "Heat.2160p" }));
    let (path, ask) = asked(&heard).pop().unwrap();
    assert_eq!(path, GRAB);
    assert_eq!(ask["guid"], json!("Heat.2160p"));
    assert_eq!(ask["indexer_id"], json!("nyaa"));
    assert_eq!(ask["scope"], json!({ "kind": "all" }));
}

#[tokio::test]
async fn searching_a_title_nothing_was_found_for_grabs_nothing() {
    let (t, heard) = finding(json!({ "releases": [] }));

    let (status, body) = post(&t, "/api/requests/r1/auto-search", None).await;

    assert_eq!(
        (status, body),
        (StatusCode::OK, json!({ "grabbed": false }))
    );
    assert_eq!(asked(&heard).len(), 1);
}

#[tokio::test]
async fn a_release_grabbed_by_hand_goes_to_the_module_under_the_scope_it_was_found_with() {
    let (t, heard) = finding(json!({}));
    let grab = json!({ "guid": "g1", "indexerId": "nyaa", "scope": "season", "season": 2 });

    let (status, body) = post(&t, "/api/requests/r1/grab", Some(grab)).await;

    assert_eq!(
        (status, body),
        (StatusCode::OK, json!({ "ok": true, "id": "r1" }))
    );
    let ask = json!({
        "request_id": "r1",
        "scope": { "kind": "season", "season": 2 },
        "guid": "g1",
        "indexer_id": "nyaa",
    });
    assert_eq!(asked(&heard), [(GRAB.to_string(), ask)]);
}

#[tokio::test]
async fn what_the_module_refuses_is_what_the_admin_reads() {
    let t = test_app();
    let refuses = |_: &str, _: &Value| Some(json!({ "Err": "the VPN is closed" }));
    module_answering(&t, (MODULE, "acquisition"), Arc::new(refuses));
    let grab = json!({ "guid": "g1", "indexerId": "nyaa" });

    let (status, body) = post(&t, "/api/requests/r1/grab", Some(grab)).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["error"], json!("the VPN is closed"));
}

#[tokio::test]
async fn a_search_for_everything_missing_runs_once_at_a_time() {
    let t = test_app();
    let (end, held) = mpsc::channel::<()>();
    let held = Mutex::new(held);
    t.state.jobs.register_remote(
        "acquisition.search",
        Category::Acquisition,
        None,
        Arc::new(move |_| {
            let _ = held.lock().unwrap().recv();
            Ok(())
        }),
    );

    let (started, run) = post(&t, "/api/requests/search-missing", None).await;
    let (again, refusal) = post(&t, "/api/requests/search-missing", None).await;
    drop(end);

    assert_eq!(started, StatusCode::OK);
    assert!(!run["runId"].is_null());
    assert_eq!(again, StatusCode::CONFLICT);
    assert_eq!(refusal["error"], json!("a search pass is already running"));
}
