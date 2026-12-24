use axum::http::StatusCode;
use serde_json::json;

use super::it_home::recommended_ids;
use crate::api::test_support::{demo_item_id, demo_library_ids, grant_libraries, test_app};

#[tokio::test]
async fn a_loved_title_leaves_the_home_recommendations_until_it_is_forgotten() {
    let t = test_app();
    let (_, home) = t.owner().get("/api/home").await;
    let title = recommended_ids(&home)
        .into_iter()
        .next()
        .expect("a recommended title");

    let (loved, _) = t
        .owner()
        .put(&format!("/api/reactions/{title}/love"), None)
        .await;
    let (_, again) = t.owner().get("/api/home").await;
    let (_, listed) = t.owner().get("/api/reactions").await;
    let (forgotten, _) = t.owner().delete(&format!("/api/reactions/{title}")).await;
    let (_, emptied) = t.owner().get("/api/reactions").await;

    assert_eq!(loved, StatusCode::NO_CONTENT);
    assert!(!recommended_ids(&again).contains(&title));
    assert_eq!(listed, json!([{ "id": title, "reaction": "love" }]));
    assert_eq!(forgotten, StatusCode::NO_CONTENT);
    assert_eq!(emptied, json!([]));
}

#[tokio::test]
async fn a_new_reaction_replaces_not_interested_on_the_same_title() {
    let t = test_app();
    let film = demo_item_id("Spirited Away");

    t.owner()
        .put(&format!("/api/not-interested/{film}"), None)
        .await;
    t.owner()
        .put(&format!("/api/reactions/{film}/like"), None)
        .await;
    let (_, listed) = t.owner().get("/api/reactions").await;
    let (_, refused) = t.owner().get("/api/not-interested").await;

    assert_eq!(listed, json!([{ "id": film, "reaction": "like" }]));
    assert_eq!(refused, json!([]));
}

#[tokio::test]
async fn a_reaction_the_server_does_not_know_is_refused() {
    let t = test_app();
    let film = demo_item_id("Spirited Away");

    let (status, _) = t
        .owner()
        .put(&format!("/api/reactions/{film}/meh"), None)
        .await;
    let (_, listed) = t.owner().get("/api/reactions").await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(listed, json!([]));
}

#[tokio::test]
async fn a_title_outside_the_callers_libraries_takes_no_reaction() {
    let t = test_app();
    let (viewer_id, viewer) = t.member("v");
    let (_, shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[shows_lib]);
    let film = demo_item_id("Spirited Away");

    let (status, _) = t
        .signed_in(&viewer)
        .put(&format!("/api/reactions/{film}/love"), None)
        .await;
    let (_, listed) = t.signed_in(&viewer).get("/api/reactions").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(listed, json!([]));
}
