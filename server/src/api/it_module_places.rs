use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{get, installed_module, seed_session, send, test_app};
use crate::model::Permission;

const PLACES: &str = "/api/admin/modules/places";
const SUBS: &str = "tv.kroma.subs";

fn arranged() -> Value {
    json!({ "places": {
        "title.actions": { "order": [], "hidden": [SUBS] },
        "home-row": { "order": ["tv.kroma.picks", SUBS], "hidden": [] },
    } })
}

#[tokio::test]
async fn the_admin_reads_back_the_arrangement_it_stored() {
    let t = test_app();
    send(&t.app, "PUT", PLACES, Some(&t.token), Some(arranged())).await;

    let (status, body) = get(&t.app, PLACES, Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, arranged());
}

#[tokio::test]
async fn a_server_nobody_arranged_answers_no_place() {
    let t = test_app();

    let (_, body) = get(&t.app, PLACES, Some(&t.token)).await;

    assert_eq!(body, json!({ "places": {} }));
}

#[tokio::test]
async fn only_an_admin_may_replace_the_arrangement() {
    let t = test_app();
    let (_, viewer) = seed_session(&t.state, "v@test.dev", "viewer", &[Permission::Playback]);

    let (status, _) = send(&t.app, "PUT", PLACES, Some(&viewer), Some(arranged())).await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert_eq!(get(&t.app, PLACES, Some(&t.token)).await.1, json!({ "places": {} }));
}

#[tokio::test]
async fn every_signed_in_user_reads_where_the_admin_put_each_module() {
    let t = test_app();
    let (_, viewer) = seed_session(&t.state, "v@test.dev", "viewer", &[Permission::Playback]);
    installed_module(&t, SUBS, "");
    send(&t.app, "PUT", PLACES, Some(&t.token), Some(arranged())).await;

    let (_, body) = get(&t.app, "/api/modules", Some(&viewer)).await;

    let subs = body
        .as_array()
        .and_then(|all| all.iter().find(|module| module["id"] == SUBS))
        .cloned();
    assert_eq!(
        subs.map(|module| module["places"].clone()),
        Some(json!({ "home-row": { "rank": 1 }, "title.actions": { "hidden": true } }))
    );
}
