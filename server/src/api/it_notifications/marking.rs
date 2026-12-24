use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{TestApp, test_app};

use super::{inbox, notify_user, unread};

async fn mark(t: &TestApp, session: &str, how: (&str, serde_json::Value)) -> serde_json::Value {
    let (state, which) = how;
    let route = format!("/api/notifications/{state}");
    let (status, answer) = t.signed_in(session).post(&route, which).await;
    assert_eq!(status, StatusCode::OK, "{route}");
    answer["unread"].clone()
}

fn first_of(inbox: &serde_json::Value) -> serde_json::Value {
    json!({ "ids": [inbox["notifications"][0]["id"]] })
}

#[tokio::test]
async fn marking_all_read_clears_the_badge() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana3");
    notify_user(&t, &ana_id, "Dune");
    notify_user(&t, &ana_id, "Arrival");

    let left = mark(&t, &ana, ("read", json!({}))).await;

    let inbox = inbox(&t, &ana).await;
    assert_eq!([&left, &inbox["unread"]], [&json!(0), &json!(0)]);
    // The rows are still there, just read.
    assert_eq!(inbox["notifications"].as_array().unwrap().len(), 2);
    assert_eq!(inbox["notifications"][0]["read"], json!(true));
}

#[tokio::test]
async fn marking_one_leaves_the_others_as_they_were() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana4");
    notify_user(&t, &ana_id, "Dune");
    notify_user(&t, &ana_id, "Arrival");
    let first = first_of(&inbox(&t, &ana).await);

    assert_eq!(mark(&t, &ana, ("read", first.clone())).await, json!(1));
    mark(&t, &ana, ("read", json!({}))).await;
    assert_eq!(mark(&t, &ana, ("unread", first.clone())).await, json!(1));

    let back = inbox(&t, &ana).await;
    let rows = back["notifications"].as_array().unwrap();
    let put_back = rows.iter().find(|row| row["id"] == first["ids"][0]);
    assert_eq!(put_back.unwrap()["read"], json!(false));
    assert_eq!(back["unread"], json!(1));
}

#[tokio::test]
async fn marking_cannot_reach_another_users_notification() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana5");
    let (_, bo) = t.member("bo5");
    notify_user(&t, &ana_id, "Dune");
    let hers = first_of(&inbox(&t, &ana).await);

    mark(&t, &bo, ("read", hers.clone())).await;
    assert_eq!(unread(&t, &ana).await, json!(1), "Bo read Ana's mail");

    mark(&t, &ana, ("read", json!({}))).await;
    mark(&t, &bo, ("unread", hers)).await;
    assert_eq!(unread(&t, &ana).await, json!(0), "Bo unread Ana's mail");
}

#[tokio::test]
async fn a_row_survives_being_walked_back_and_forth_across_a_refetch() {
    // The bug this pins is the one a client cannot tell from a broken toggle:
    // the state flips, the inbox is refetched, and the row comes back the way it
    // was. So every step here re-reads the whole inbox rather than trusting the
    // count the write returned.
    let t = test_app();
    let (ana_id, ana) = t.member("ana14");
    notify_user(&t, &ana_id, "Dune");
    let row = first_of(&inbox(&t, &ana).await);

    for (state, read, unread) in [("read", true, 0), ("unread", false, 1), ("read", true, 0)] {
        mark(&t, &ana, (state, row.clone())).await;

        let after = inbox(&t, &ana).await;
        assert_eq!(after["notifications"][0]["read"], json!(read), "{state}");
        assert_eq!(after["unread"], json!(unread), "{state}");
    }
}

#[tokio::test]
async fn a_list_longer_than_an_inbox_can_be_is_refused() {
    let t = test_app();
    let (_ana_id, ana) = t.member("ana13");
    let ids: Vec<String> = (0..1_000).map(|n| format!("n{n}")).collect();

    for route in ["/api/notifications/read", "/api/notifications/unread"] {
        let (status, _) = t.signed_in(&ana).post(route, json!({ "ids": ids })).await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{route}");
    }
}
