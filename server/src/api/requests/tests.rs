use axum::http::StatusCode;
use serde_json::{json, Value};

use crate::api::test_support::{get, seed_session, send, test_app, TestApp};
use crate::db;
use crate::model::{Permission, RequestKind, RequestStatus};

fn requester(t: &TestApp, name: &str) -> (String, String) {
    let email = format!("{name}@test.dev");
    let perms = [Permission::Playback, Permission::RequestsCreate];
    seed_session(&t.state, &email, name, &perms)
}

fn asked_for(t: &TestApp, user_id: &str, (id, status): (&str, RequestStatus)) {
    let request = db::NewRequest {
        id: id.to_string(),
        kind: RequestKind::Movie,
        tmdb_id: 603,
        title: "The Matrix".to_string(),
        year: Some(1999),
        poster_url: None,
        seasons: None,
        episodes: None,
        status,
        requested_by: Some(user_id.to_string()),
    };
    db::insert_request(&t.state.db, &request, 1).expect("file a request");
}

async fn withdraw(t: &TestApp, token: &str, id: &str) -> (StatusCode, Value) {
    let uri = format!("/api/requests/{id}");
    send(&t.app, "DELETE", &uri, Some(token), None).await
}

fn ids(view: &Value) -> Vec<&str> {
    let requests = view["requests"].as_array().expect("requests");
    let mut ids: Vec<&str> = requests.iter().filter_map(|r| r["id"].as_str()).collect();
    ids.sort_unstable();
    ids
}

#[tokio::test]
async fn a_requester_withdraws_their_own_request_while_it_waits() {
    let t = test_app();
    let (ana, token) = requester(&t, "ana");
    asked_for(&t, &ana, ("r1", RequestStatus::Pending));

    let answer = withdraw(&t, &token, "r1").await;

    let (_, left) = get(&t.app, "/api/requests", Some(&token)).await;
    assert_eq!(answer, (StatusCode::OK, json!({ "ok": true })));
    assert_eq!(left["requests"], json!([]));
}

#[tokio::test]
async fn a_requester_cannot_withdraw_what_was_answered_or_what_is_someone_elses() {
    let t = test_app();
    let (ana, token) = requester(&t, "ana");
    let (ben, _) = requester(&t, "ben");
    asked_for(&t, &ana, ("approved", RequestStatus::Approved));
    asked_for(&t, &ben, ("bens", RequestStatus::Pending));

    let (approved, body) = withdraw(&t, &token, "approved").await;
    let (bens, _) = withdraw(&t, &token, "bens").await;

    assert_eq!(
        (approved, bens),
        (StatusCode::FORBIDDEN, StatusCode::FORBIDDEN)
    );
    assert_eq!(body["code"], json!("error.permissionDenied"));
}

#[tokio::test]
async fn a_manager_deletes_any_request_and_the_queue_hears_it() {
    let t = test_app();
    let (ana, _) = requester(&t, "ana");
    asked_for(&t, &ana, ("r1", RequestStatus::Available));
    let mut events = t.state.events.subscribe();

    let answer = withdraw(&t, &t.token, "r1").await;

    let heard = format!("{:?}", events.try_recv().expect("an event"));
    assert_eq!(answer, (StatusCode::OK, json!({ "ok": true })));
    assert!(heard.contains("r1") && heard.contains("deleted"), "{heard}");
}

#[tokio::test]
async fn withdrawing_a_request_that_is_not_there_is_not_found() {
    let t = test_app();

    let (status, body) = withdraw(&t, &t.token, "nothing").await;

    assert_eq!(status, StatusCode::NOT_FOUND);
    assert_eq!(body["code"], json!("error.requestNotFound"));
}

#[tokio::test]
async fn the_queue_shows_a_requester_their_own_and_a_manager_everyones() {
    let t = test_app();
    let (ana, token) = requester(&t, "ana");
    let (ben, _) = requester(&t, "ben");
    asked_for(&t, &ana, ("anas", RequestStatus::Pending));
    asked_for(&t, &ben, ("bens", RequestStatus::Denied));

    let (_, own) = get(&t.app, "/api/requests", Some(&token)).await;
    let (_, everyones) = get(&t.app, "/api/requests", Some(&t.token)).await;
    let (_, managers_own) = get(&t.app, "/api/requests?mine=true", Some(&t.token)).await;

    assert_eq!(ids(&own), ["anas"]);
    assert_eq!(ids(&everyones), ["anas", "bens"]);
    assert_eq!(managers_own["requests"], json!([]));
}

#[tokio::test]
async fn the_queue_counts_every_outcome() {
    let t = test_app();
    for (id, status) in [
        ("1", RequestStatus::Pending),
        ("2", RequestStatus::Denied),
        ("3", RequestStatus::Failed),
        ("4", RequestStatus::Available),
        ("5", RequestStatus::Approved),
        ("6", RequestStatus::Searching),
    ] {
        asked_for(&t, &t.user_id, (id, status));
    }

    let (status, view) = get(&t.app, "/api/requests", Some(&t.token)).await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        view["counts"],
        json!({
            "total": 6, "pending": 1, "denied": 1, "failed": 1, "available": 1, "active": 2,
        })
    );
}
