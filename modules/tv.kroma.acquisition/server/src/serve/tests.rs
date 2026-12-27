use kroma::db::testing::temp_pool;
use kroma::domain::RequestStatus;
use kroma::host::HostStorage as _;
use kroma::testing::{StubHost, TestApp};
use serde_json::{json, Value};

use super::*;
use crate::search::best::test_world::{host, monitored, want, wanted_row, Fakes};
use crate::AcquisitionModule;

mod conformance;

fn app() -> TestApp {
    TestApp::with_host(AcquisitionModule, StubHost::with_core(temp_pool("acqserve")))
}

async fn post(path: &str, body: Value) -> Value {
    app().post(path, body).await.expect(200).json()
}

#[tokio::test]
async fn every_route_is_mounted_where_the_core_calls_them() {
    let app = app();

    app.post("/_port/acquisition/search", json!({ "request_id": "r1" }))
        .await
        .expect(200);
    app.post(
        "/_port/acquisition/grab",
        json!({ "request_id": "r1", "guid": "g", "indexer_id": "i" }),
    )
    .await
    .expect(200);
    app.post(
        "/_port/acquisition/search-now",
        json!({ "kind": "show", "tmdb_id": 1396 }),
    )
    .await
    .expect(200);
}

#[tokio::test]
async fn the_core_can_ask_this_module_to_search_a_title_now() {
    let body = post(
        "/_port/acquisition/search-now",
        json!({ "kind": "show", "tmdb_id": 1396 }),
    )
    .await;

    assert_eq!(body["Ok"]["started"], false, "{body}");
    assert_eq!(body["Ok"]["reason"], "vpnClosed", "{body}");
}

#[tokio::test]
async fn the_core_grabs_a_release_out_of_the_search_it_asked_for() {
    const DUNE: &str = "Dune.2021.1080p.BluRay.x264-GRP";
    let fakes = Fakes::new().offering(&[DUNE]);
    let host = host(&fakes).await;
    let dune = monitored(RequestKind::Movie, 2, "Dune", Some(2021));
    let request = kroma::db::NewRequest {
        id: "r1".into(),
        kind: RequestKind::Movie,
        tmdb_id: 2,
        title: "Dune".into(),
        status: RequestStatus::Approved,
        ..Default::default()
    };
    kroma::db::insert_request(host.db(), &request, 1).unwrap();
    let mut wanted = wanted_row("m1", &dune, None, None, "wanted");
    wanted.request_id = Some("r1".into());
    want(&host, &[wanted]);
    let app = TestApp::with_host(AcquisitionModule, host);

    let ask = json!({ "request_id": "r1", "guid": DUNE, "indexer_id": "idx1" });
    let found = app.post("/_port/acquisition/search", ask.clone()).await;
    let grabbed = app.post("/_port/acquisition/grab", ask).await;

    let found: Value = found.expect(200).json();
    assert_eq!(found["Ok"]["releases"][0]["title"], DUNE, "{found}");
    assert_eq!(grabbed.expect(200).json::<Value>()["Ok"], "dl1");
    assert_eq!(fakes.grabbed_rows(), [["m1"]]);
}

#[tokio::test]
async fn a_search_now_for_a_kind_nobody_has_answers_err_not_a_500() {
    let body = post(
        "/_port/acquisition/search-now",
        json!({ "kind": "sideways", "tmdb_id": 1 }),
    )
    .await;

    assert_eq!(body["Err"], "unknown kind sideways", "{body}");
}

#[tokio::test]
async fn a_scoped_search_is_accepted_and_answers_inside_the_envelope() {
    for scope in [
        json!({ "kind": "movie" }),
        json!({ "kind": "season", "season": 2 }),
        json!({ "kind": "episode", "season": 2, "episode": 5 }),
    ] {
        let body = post(
            "/_port/acquisition/search",
            json!({ "request_id": "r1", "scope": scope }),
        )
        .await;

        assert!(body["Err"].as_str().is_some(), "{body}");
    }
}

#[test]
fn each_scope_of_the_contract_searches_the_same_scope_here() {
    let scopes = [
        (json!({ "kind": "all" }), SearchScope::All),
        (json!({ "kind": "movie" }), SearchScope::Movie),
        (json!({ "kind": "season", "season": 2 }), SearchScope::Season { season: 2 }),
        (
            json!({ "kind": "episode", "season": 2, "episode": 5 }),
            SearchScope::Episode { season: 2, episode: 5 },
        ),
        (json!({ "kind": "sideways" }), SearchScope::Movie),
    ];

    for (sent, searched) in scopes {
        let read: Scope = serde_json::from_value(sent).unwrap();

        assert_eq!(scope(read), searched);
    }
}

#[tokio::test]
async fn a_search_for_a_request_that_is_not_there_answers_err_not_a_500() {
    let body = post("/_port/acquisition/search", json!({ "request_id": "nope" })).await;

    let err = body["Err"].as_str().expect("an Err envelope");
    assert!(err.contains("request not found"), "{err}");
}

#[tokio::test]
async fn a_grab_for_a_request_that_is_not_there_answers_err_too() {
    let body = post(
        "/_port/acquisition/grab",
        json!({ "request_id": "nope", "guid": "g", "indexer_id": "i" }),
    )
    .await;

    assert!(body["Err"].as_str().is_some(), "{body}");
}

#[tokio::test]
async fn a_body_missing_a_field_reads_with_its_default_and_answers_inside_the_envelope() {
    let empty = post("/_port/acquisition/search", json!({})).await;
    let no_indexer = post(
        "/_port/acquisition/grab",
        json!({ "request_id": "r1", "guid": "g" }),
    )
    .await;

    assert!(empty["Err"].as_str().is_some(), "{empty}");
    assert!(no_indexer["Err"].as_str().is_some(), "{no_indexer}");
}

#[test]
fn a_search_that_started_answers_how_many_units_it_works_through() {
    let started = Started {
        started: true,
        reason: None,
        units: Some(7),
    };

    let answered = answer(started);

    assert!(answered.started);
    assert_eq!(answered.units, Some(7));
    assert_eq!(answered.reason, None);
}

#[test]
fn every_refusal_crosses_under_its_own_name() {
    let refusals = [
        (NotStarted::Busy, Refusal::Busy),
        (NotStarted::NoIndexer, Refusal::NoIndexer),
        (NotStarted::VpnClosed, Refusal::VpnClosed),
    ];

    for (reason, crossed) in refusals {
        let started = Started {
            started: false,
            reason: Some(reason),
            units: None,
        };
        assert_eq!(answer(started).reason, Some(crossed));
    }
}

#[test]
fn a_unit_names_the_same_episode_on_both_sides() {
    let asked = SearchUnit {
        season: Some(1),
        episode: Some(3),
    };

    assert_eq!(
        unit(&asked),
        Unit {
            season: Some(1),
            episode: Some(3)
        }
    );
}
