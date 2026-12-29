use axum::http::StatusCode;
use kroma_requests::testing::FakeTmdb;
use serde_json::{json, Value};

use crate::api::test_support::{seed_session, test_app, test_app_with_tmdb, TestApp};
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
        status,
        requested_by: Some(user_id.to_string()),
        ..db::NewRequest::default()
    };
    db::insert_request(&t.state.db, &request, 1).expect("file a request");
}

async fn withdraw(t: &TestApp, token: &str, id: &str) -> (StatusCode, Value) {
    let uri = format!("/api/requests/{id}");
    t.signed_in(token).delete(&uri).await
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

    let (_, left) = t.signed_in(&token).get("/api/requests").await;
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

    let (_, own) = t.signed_in(&token).get("/api/requests").await;
    let (_, everyones) = t.owner().get("/api/requests").await;
    let (_, managers_own) = t.owner().get("/api/requests?mine=true").await;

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

    let (status, view) = t.owner().get("/api/requests").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(
        view["counts"],
        json!({
            "total": 6, "pending": 1, "denied": 1, "failed": 1, "available": 1, "active": 2,
        })
    );
}

#[tokio::test]
async fn a_live_download_is_the_status_of_a_request_somebody_approved_and_of_no_other() {
    let t = test_app();
    for (id, status, grab) in [
        ("arriving", RequestStatus::Approved, "downloading"),
        ("landing", RequestStatus::Available, "completed"),
        ("waiting", RequestStatus::Pending, "downloading"),
    ] {
        asked_for(&t, &t.user_id, (id, status));
        t.sql(&format!(
            "INSERT INTO downloads \
             (id,client_id,client_ref,request_id,kind,tmdb_id,release_title,magnet_or_url,status,progress,grabbed_at) \
             VALUES ('{id}','c1','{id}','{id}','movie',603,'The.Matrix','magnet:?x','{grab}',0.5,1)"
        ));
    }

    let (_, view) = t.owner().get("/api/requests").await;

    let shown = |id: &str| {
        let requests = view["requests"].as_array().unwrap();
        let request = requests.iter().find(|r| r["id"] == id).unwrap();
        (request["status"].clone(), request["progress"].clone())
    };
    assert_eq!(shown("arriving"), (json!("downloading"), json!(0.5)));
    assert_eq!(shown("landing"), (json!("importing"), json!(0.5)));
    assert_eq!(shown("waiting"), (json!("pending"), Value::Null));
}

#[tokio::test]
async fn a_denial_keeps_the_managers_note_and_a_blank_one_is_no_note() {
    let t = test_app();
    asked_for(&t, &t.user_id, ("why", RequestStatus::Pending));
    asked_for(&t, &t.user_id, ("blank", RequestStatus::Pending));
    let owner = t.owner();
    let denied = async |id: &str, note: &str| {
        let uri = format!("/api/requests/{id}/deny");
        owner.post(&uri, json!({ "note": note })).await.1
    };

    let why = denied("why", "not this year").await;
    let blank = denied("blank", "  ").await;

    assert_eq!(why["status"], json!("denied"));
    assert_eq!(why["note"], json!("not this year"));
    assert_eq!(blank["note"], Value::Null);
}

#[tokio::test]
async fn a_request_waits_for_a_manager_who_approves_it() {
    let t = test_app_with_tmdb();
    let film = json!({ "id": 1_464_544, "title": "Sender", "release_date": "2020-05-01" });
    let _tmdb = FakeTmdb::start_shared(move |_| (200, film.clone()));
    let (_, token) = requester(&t, "ana");
    let body = json!({ "kind": "movie", "tmdbId": 1_464_544 });

    let (asked, waiting) = t.signed_in(&token).post("/api/requests", body).await;
    let uri = format!(
        "/api/requests/{}/approve",
        waiting["id"].as_str().expect("an id")
    );
    let (approved, answered) = t.owner().post(&uri, None).await;

    assert_eq!((asked, approved), (StatusCode::OK, StatusCode::OK));
    assert_eq!(
        (&waiting["title"], &waiting["status"]),
        (&json!("Sender"), &json!("pending"))
    );
    assert_eq!(answered["id"], waiting["id"]);
    assert_ne!(answered["status"], "pending");
}
