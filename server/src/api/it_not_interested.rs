use axum::http::StatusCode;
use serde_json::json;

use super::it_home::recommended_ids;
use crate::api::test_support::{demo_item_id, demo_library_ids, grant_libraries, test_app};

#[tokio::test]
async fn a_title_marked_not_interested_leaves_the_home_at_once_until_it_is_taken_back() {
    let t = test_app();
    let (_, home) = t.owner().get("/api/home").await;
    let title = recommended_ids(&home)
        .into_iter()
        .next()
        .expect("a recommended title");

    let (marked, _) = t
        .owner()
        .put(&format!("/api/not-interested/{title}"), None)
        .await;
    let (_, again) = t.owner().get("/api/home").await;
    let (_, listed) = t.owner().get("/api/not-interested").await;
    let (taken_back, _) = t
        .owner()
        .delete(&format!("/api/not-interested/{title}"))
        .await;
    let (_, emptied) = t.owner().get("/api/not-interested").await;

    assert_eq!(marked, StatusCode::NO_CONTENT);
    assert!(!recommended_ids(&again).contains(&title));
    assert_eq!(listed, json!([title]));
    assert_eq!(taken_back, StatusCode::NO_CONTENT);
    assert_eq!(emptied, json!([]));
}

#[tokio::test]
async fn a_title_outside_the_callers_libraries_is_not_marked() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("v");
    let (_, shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[shows_lib]);
    let film = demo_item_id("Spirited Away");

    let (status, _) = t
        .signed_in(&viewer)
        .put(&format!("/api/not-interested/{film}"), None)
        .await;
    let (_, listed) = t.signed_in(&viewer).get("/api/not-interested").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(listed, json!([]));
}

#[tokio::test]
async fn a_title_marked_not_interested_leaves_every_more_like_this_rail() {
    let t = test_app();
    let seed = demo_item_id("Spirited Away");
    let rail = format!("/api/items/{seed}/similar");
    let (_, before) = t.owner().get(&rail).await;
    let title = ids(&before).into_iter().next().expect("a similar title");

    t.owner()
        .put(&format!("/api/not-interested/{title}"), None)
        .await;
    let (_, after) = t.owner().get(&rail).await;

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
