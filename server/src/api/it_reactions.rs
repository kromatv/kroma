use axum::http::StatusCode;
use serde_json::json;

use super::it_home::recommended_ids;
use crate::api::test_support::{
    demo_item_id, demo_library_ids, get, grant_libraries, seed_session, send, test_app,
};
use crate::model::Permission;

#[tokio::test]
async fn a_loved_title_leaves_the_home_recommendations_until_it_is_forgotten() {
    let t = test_app();
    let (_, home) = get(&t.app, "/api/home", Some(&t.token)).await;
    let title = recommended_ids(&home)
        .into_iter()
        .next()
        .expect("a recommended title");

    let (loved, _) = send(
        &t.app,
        "PUT",
        &format!("/api/reactions/{title}/love"),
        Some(&t.token),
        None,
    )
    .await;
    let (_, again) = get(&t.app, "/api/home", Some(&t.token)).await;
    let (_, listed) = get(&t.app, "/api/reactions", Some(&t.token)).await;
    let (forgotten, _) = send(
        &t.app,
        "DELETE",
        &format!("/api/reactions/{title}"),
        Some(&t.token),
        None,
    )
    .await;
    let (_, emptied) = get(&t.app, "/api/reactions", Some(&t.token)).await;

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

    send(
        &t.app,
        "PUT",
        &format!("/api/not-interested/{film}"),
        Some(&t.token),
        None,
    )
    .await;
    send(
        &t.app,
        "PUT",
        &format!("/api/reactions/{film}/like"),
        Some(&t.token),
        None,
    )
    .await;
    let (_, listed) = get(&t.app, "/api/reactions", Some(&t.token)).await;
    let (_, refused) = get(&t.app, "/api/not-interested", Some(&t.token)).await;

    assert_eq!(listed, json!([{ "id": film, "reaction": "like" }]));
    assert_eq!(refused, json!([]));
}

#[tokio::test]
async fn a_reaction_the_server_does_not_know_is_refused() {
    let t = test_app();
    let film = demo_item_id("Spirited Away");

    let (status, _) = send(
        &t.app,
        "PUT",
        &format!("/api/reactions/{film}/meh"),
        Some(&t.token),
        None,
    )
    .await;
    let (_, listed) = get(&t.app, "/api/reactions", Some(&t.token)).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(listed, json!([]));
}

#[tokio::test]
async fn a_title_outside_the_callers_libraries_takes_no_reaction() {
    let t = test_app();
    let (viewer_id, viewer) = seed_session(&t.state, "v@test.dev", "v", &[Permission::Playback]);
    let (_, shows_lib) = demo_library_ids();
    grant_libraries(&t.state, &viewer_id, &[shows_lib]);
    let film = demo_item_id("Spirited Away");

    let (status, _) = send(
        &t.app,
        "PUT",
        &format!("/api/reactions/{film}/love"),
        Some(&viewer),
        None,
    )
    .await;
    let (_, listed) = get(&t.app, "/api/reactions", Some(&viewer)).await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(listed, json!([]));
}
