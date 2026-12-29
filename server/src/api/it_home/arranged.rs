use axum::http::StatusCode;
use kroma_engine::services::sections::ROW_KINDS;
use serde_json::{Value, json};

use crate::api::test_support::{
    TestApp, demo_library_ids, grant_libraries, seed_session, test_app,
};
use crate::model::Permission;

const ROWS: &str = "/api/admin/home/rows";
const NEWEST_LAYOUTS: &str = "/api/home?view=card&layouts=hero,spotlight,ranked,wide";

fn nothing_arranged() -> Value {
    json!({ "kinds": ROW_KINDS, "order": [], "hidden": [] })
}

fn ids(home: &Value) -> Vec<&str> {
    let sections = home.as_array().into_iter().flatten();
    sections
        .filter_map(|section| section["id"].as_str())
        .collect()
}

async fn homes(t: &TestApp, token: &str) -> [Value; 2] {
    let (_, any_app) = t.signed_in(token).get("/api/home").await;
    let (_, newest) = t.signed_in(token).get(NEWEST_LAYOUTS).await;
    [any_app, newest]
}

#[tokio::test]
async fn a_server_nobody_arranged_lists_every_kind_of_row_and_hides_none() {
    let t = test_app();

    let (status, body) = t.owner().get(ROWS).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body, nothing_arranged());
}

#[tokio::test]
async fn an_arrangement_of_nothing_leaves_every_home_as_it_was() {
    let t = test_app();
    let before = homes(&t, &t.token).await;

    t.owner()
        .put(ROWS, json!({ "order": [], "hidden": [] }))
        .await;

    assert!(ids(&before[1]).len() > 2, "{:?}", ids(&before[1]));
    assert_eq!(homes(&t, &t.token).await, before);
}

#[tokio::test]
async fn what_the_admin_arranged_is_the_home_of_every_account_in_every_app() {
    let t = test_app();
    let (_, viewer) = t.member("v");
    let before = homes(&t, &viewer).await;

    let (status, stored) = t
        .owner()
        .put(ROWS, json!({ "order": ["recent"], "hidden": ["trending"] }))
        .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        stored,
        json!({ "kinds": ROW_KINDS, "order": ["recent"], "hidden": ["trending"] })
    );
    let [any_app, newest] = homes(&t, &viewer).await;
    assert_eq!(ids(&before[0]), ["for-you", "recent"]);
    assert_eq!(ids(&any_app), ["recent", "for-you"]);
    assert_eq!(ids(&newest), ["hero", "recent", "for-you"]);
}

#[tokio::test]
async fn a_hidden_list_of_saved_titles_reaches_a_held_viewer_bare() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("v");
    let (_, shows) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[shows]);

    t.owner().put(ROWS, json!({ "hidden": ["my-list"] })).await;

    let [any_app, newest] = homes(&t, &viewer).await;
    for home in [&any_app, &newest] {
        let last = home
            .as_array()
            .and_then(|sections| sections.last())
            .unwrap();
        assert_eq!(
            (&last["id"], &last["items"]),
            (&json!("my-list"), &json!([]))
        );
    }
}

#[tokio::test]
async fn only_an_admin_may_read_or_replace_the_arrangement() {
    let t = test_app();
    let (_, viewer) = seed_session(&t.state, "v@test.dev", "viewer", &[Permission::Playback]);

    let (read, _) = t.signed_in(&viewer).get(ROWS).await;
    let (replaced, _) = t
        .signed_in(&viewer)
        .put(ROWS, json!({ "hidden": ["genre"] }))
        .await;

    assert_eq!([read, replaced], [StatusCode::FORBIDDEN; 2]);
    assert_eq!(t.owner().get(ROWS).await.1, nothing_arranged());
}
