use axum::http::StatusCode;
use serde_json::json;

use super::it_home::recommended_ids;
use crate::api::test_support::{
    demo_item_id, demo_library_ids, get, grant_libraries, seed_session, send, test_app,
};
use crate::model::Permission;

#[tokio::test]
async fn a_title_marked_not_interested_leaves_the_home_at_once_until_it_is_taken_back() {
    let t = test_app();
    let (_, home) = get(&t.app, "/api/home", Some(&t.token)).await;
    let title = recommended_ids(&home).into_iter().next().expect("a recommended title");

    let (marked, _) = send(&t.app, "PUT", &format!("/api/not-interested/{title}"), Some(&t.token), None).await;
    let (_, again) = get(&t.app, "/api/home", Some(&t.token)).await;
    let (_, listed) = get(&t.app, "/api/not-interested", Some(&t.token)).await;
    let (taken_back, _) = send(&t.app, "DELETE", &format!("/api/not-interested/{title}"), Some(&t.token), None).await;
    let (_, emptied) = get(&t.app, "/api/not-interested", Some(&t.token)).await;

    assert_eq!(marked, StatusCode::NO_CONTENT);
    assert!(!recommended_ids(&again).contains(&title));
    assert_eq!(listed, json!([title]));
    assert_eq!(taken_back, StatusCode::NO_CONTENT);
    assert_eq!(emptied, json!([]));
}

#[tokio::test]
async fn a_title_outside_the_callers_libraries_is_not_marked() {
    let t = test_app();
    let (viewer_id, viewer) = seed_session(&t.state, "v@test.dev", "v", &[Permission::Playback]);
    let (_, shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[shows_lib]);
    let film = demo_item_id("Spirited Away");

    let (status, _) = send(&t.app, "PUT", &format!("/api/not-interested/{film}"), Some(&viewer), None).await;
    let (_, listed) = get(&t.app, "/api/not-interested", Some(&viewer)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(listed, json!([]));
}

#[tokio::test]
async fn a_title_marked_not_interested_leaves_every_more_like_this_rail() {
    let t = test_app();
    let seed = demo_item_id("Spirited Away");
    let rail = format!("/api/items/{seed}/similar");
    let (_, before) = get(&t.app, &rail, Some(&t.token)).await;
    let title = ids(&before).into_iter().next().expect("a similar title");

    send(&t.app, "PUT", &format!("/api/not-interested/{title}"), Some(&t.token), None).await;
    let (_, after) = get(&t.app, &rail, Some(&t.token)).await;

    assert!(!ids(&after).contains(&title));
}

fn ids(items: &serde_json::Value) -> Vec<String> {
    items
        .as_array()
        .into_iter()
        .flatten()
        .filter_map(|item| item["id"].as_str().map(str::to_string))
        .collect()
}
