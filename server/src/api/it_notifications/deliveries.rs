use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{TestApp, test_app};

use super::subscription;

const ENDPOINT: &str = "https://push.example/wpush/v2/records";

async fn one_failed_push(t: &TestApp, session: &str) {
    t.signed_in(session)
        .post("/api/push/subscribe", subscription(ENDPOINT))
        .await;
    t.signed_in(session).post("/api/push/test", json!({})).await;
}

#[tokio::test]
async fn a_push_that_went_nowhere_is_on_the_record_with_the_reason() {
    let t = test_app();
    let (_id, ana) = t.member("record1");
    one_failed_push(&t, &ana).await;

    let (status, body) = t.signed_in(&ana).get("/api/notifications/deliveries").await;

    assert_eq!(status, StatusCode::OK);
    let row = &body["deliveries"][0];
    assert_eq!(row["status"], json!("failed"));
    assert_eq!(row["device"], json!("Firefox on Mac"));
    assert_eq!(row["transport"], json!("webpush"));
    assert!(!row["error"].as_str().unwrap_or_default().is_empty());
}

#[tokio::test]
async fn an_address_a_push_service_quoted_back_reaches_neither_view() {
    let t = test_app();
    let (_id, ana) = t.member("record6");
    one_failed_push(&t, &ana).await;
    let conn = t.state.db.get().unwrap();
    let found = kroma_db::push_subs::find_by_endpoint(&conn, ENDPOINT);
    let sub = found.unwrap().unwrap();
    drop(conn);

    crate::services::notify::record::attempt(
        &t.state.db,
        "n1",
        &sub,
        crate::model::DeliveryStatus::Failed,
        Some(format!("BadDeviceToken: {ENDPOINT} is not registered")),
    );

    let (_, own) = t.signed_in(&ana).get("/api/notifications/deliveries").await;
    let (_, admin) = t.owner().get("/api/admin/notifications/deliveries").await;
    for (whose, body) in [("the reader's", own), ("the admin's", admin)] {
        let text = body.to_string();
        assert!(
            text.contains("BadDeviceToken"),
            "{whose} view lost the reason"
        );
        for address in [ENDPOINT, "/wpush/v2/records"] {
            assert!(!text.contains(address), "{whose} view carried {address}");
        }
    }
}

#[tokio::test]
async fn a_delivery_record_names_the_device_and_never_its_address() {
    let t = test_app();
    let (_id, ana) = t.member("record2");
    one_failed_push(&t, &ana).await;

    let (_, own) = t.signed_in(&ana).get("/api/notifications/deliveries").await;
    let (_, admin) = t.owner().get("/api/admin/notifications/deliveries").await;

    let registered = subscription(ENDPOINT);
    let credentials =
        ["endpoint", "p256dh", "auth"].map(|field| registered[field].as_str().unwrap().to_string());
    for (whose, body) in [("the reader's", own), ("the admin's", admin)] {
        let text = body.to_string();
        for credential in &credentials {
            assert!(
                !text.contains(credential),
                "{whose} view carried a credential"
            );
        }
        assert!(
            text.contains("Firefox on Mac"),
            "{whose} view named no device"
        );
    }
}

#[tokio::test]
async fn the_record_is_scoped_to_the_caller_like_the_inbox_it_explains() {
    let t = test_app();
    let (_id, ana) = t.member("record3");
    let (_id2, bo) = t.member("record4");
    one_failed_push(&t, &ana).await;

    let (_, theirs) = t.signed_in(&bo).get("/api/notifications/deliveries").await;

    assert_eq!(theirs["deliveries"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn the_admin_sees_whose_device_each_attempt_was_and_a_member_sees_nothing() {
    let t = test_app();
    let (ana_id, ana) = t.member("record5");
    one_failed_push(&t, &ana).await;

    let (status, body) = t.owner().get("/api/admin/notifications/deliveries").await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["deliveries"][0]["account"]["id"], json!(ana_id));
    assert_eq!(
        body["deliveries"][0]["account"]["username"],
        json!("record5")
    );
    let (refused, _) = t
        .signed_in(&ana)
        .get("/api/admin/notifications/deliveries")
        .await;
    assert_eq!(refused, StatusCode::FORBIDDEN);
}
