use axum::http::StatusCode;
use serde_json::{Value, json};

use super::creating::kids_profile;
use crate::api::test_support::{TestApp, seed_session, test_app};
use crate::model::Permission;

async fn dress(t: &TestApp, id: &str, body: Value) -> StatusCode {
    let uri = format!("/api/admin/users/{id}");
    t.owner().patch(&uri, body).await.0
}

async fn member(t: &TestApp, id: &str) -> Value {
    let (_, members) = t.owner().get("/api/admin/users").await;
    members["users"]
        .as_array()
        .and_then(|rows| rows.iter().find(|row| row["id"] == json!(id)))
        .cloned()
        .expect("a member")
}

#[tokio::test]
async fn an_admin_gives_a_kids_profile_another_avatar_which_it_keeps_through_other_edits() {
    let t = test_app();
    let kid = kids_profile(&t, "Léo").await;

    let mut worn = Vec::new();
    for edit in [
        json!({ "avatar": "hero" }),
        json!({ "avatar": "zen" }),
        json!({ "username": "Léa" }),
    ] {
        assert_eq!(dress(&t, &kid, edit).await, StatusCode::NO_CONTENT);
        worn.push(member(&t, &kid).await["avatarUrl"].clone());
    }

    let zen = "/api/avatars/zen.webp";
    assert_eq!(worn, ["/api/avatars/hero.webp", zen, zen]);
}

#[tokio::test]
async fn a_kids_profile_wears_only_an_avatar_the_server_draws() {
    let t = test_app();
    let kid = kids_profile(&t, "Léo").await;
    let worn = member(&t, &kid).await["avatarUrl"].clone();

    let unknown = dress(&t, &kid, json!({ "avatar": "../../etc/passwd" })).await;

    assert_eq!(unknown, StatusCode::BAD_REQUEST);
    assert_eq!(member(&t, &kid).await["avatarUrl"], worn);
}

#[tokio::test]
async fn an_admin_never_changes_the_picture_of_an_account_a_person_signs_in_to() {
    let t = test_app();
    let (ana, _) = seed_session(&t.state, "ana@test.dev", "Ana", &[Permission::Playback]);
    let worn = member(&t, &ana).await["avatarUrl"].clone();

    let refused = dress(&t, &ana, json!({ "avatar": "hero" })).await;

    assert_eq!(refused, StatusCode::CONFLICT);
    assert_eq!(member(&t, &ana).await["avatarUrl"], worn);
}
