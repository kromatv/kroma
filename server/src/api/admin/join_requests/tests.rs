use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{seed_session, send, test_app, TestApp};
use crate::db;
use crate::model::Permission;

fn lea_asks(t: &TestApp) -> String {
    let applicant = db::Applicant {
        issuer: "https://id.test",
        subject: "sub-lea",
        username: "lea",
        email: "lea@id.test",
        name: None,
    };
    let list = db::WaitingList {
        now: 10,
        expired_before: 0,
        max_waiting: 5,
    };
    db::file_join_request(&t.state.db, &applicant, &list).expect("file a join request");
    let waiting = db::list_join_requests(&t.state.db, false).expect("the waiting list");
    waiting[0].id.clone()
}

async fn approve(t: &TestApp, id: &str, body: Value) -> (StatusCode, Value) {
    let uri = format!("/api/admin/join-requests/{id}/approve");
    send(&t.app, "POST", &uri, Some(&t.token), Some(body)).await
}

#[tokio::test]
async fn a_person_let_in_as_they_stand_may_only_watch() {
    let t = test_app();
    let request = lea_asks(&t);

    let (status, body) = approve(&t, &request, json!({})).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["user"]["username"], json!("lea"));
    assert_eq!(body["user"]["permissions"], json!(["playback"]));
    let id = body["user"]["id"].as_str().unwrap();
    assert!(db::whats_new_seen(&t.state.db, id).unwrap().is_some());
}

#[tokio::test]
async fn a_request_that_is_gone_is_neither_approved_nor_forgotten() {
    let t = test_app();

    let approved = approve(&t, "nothing", json!({})).await;
    let forgotten = t.owner().delete("/api/admin/join-requests/nothing").await;

    for (status, body) in [approved, forgotten] {
        assert_eq!(status, StatusCode::NOT_FOUND);
        assert_eq!(body["code"], json!("sso.requestUnknown"));
    }
}

#[tokio::test]
async fn approving_under_a_name_or_an_address_somebody_has_is_a_conflict() {
    let t = test_app();
    let request = lea_asks(&t);

    let (name, name_body) = approve(&t, &request, json!({ "username": "owner" })).await;
    seed_session(&t.state, "lea@id.test", "lea2", &[Permission::Playback]);
    let (email, email_body) = approve(&t, &request, json!({})).await;

    assert_eq!((name, email), (StatusCode::CONFLICT, StatusCode::CONFLICT));
    assert_eq!(name_body["code"], json!("auth.usernameTaken"));
    assert_eq!(email_body["code"], json!("auth.emailTaken"));
}

#[tokio::test]
async fn approving_with_more_libraries_than_a_grant_holds_is_refused() {
    let t = test_app();
    let request = lea_asks(&t);
    let libraries: Vec<String> = (0..257).map(|n| format!("library-{n}")).collect();

    let (status, body) = approve(&t, &request, json!({ "libraries": libraries })).await;

    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert_eq!(body["code"], json!("admin.tooManyLibraries"));
}
