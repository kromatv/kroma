use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;

#[tokio::test]
async fn a_written_notification_reaches_people_with_its_own_words() {
    let t = test_app();
    let (_id, member) = t.member("reader");

    let (status, body) = t
        .owner()
        .post(
            "/api/admin/notifications",
            json!({
                "title": "Maintenance tonight",
                "body": "The server reboots at nine.",
                "category": "system",
                "link": "/",
                "target": "everyone",
            }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(2));

    let (_, inbox) = t.signed_in(&member).get("/api/notifications").await;
    let row = &inbox["notifications"][0];
    // The words the admin typed, not a key - the core has no catalog entry for
    // "Maintenance tonight" and never will.
    assert_eq!(row["title"], json!("Maintenance tonight"));
    assert_eq!(row["body"], json!("The server reboots at nine."));
    // It belongs to a bucket a reader can mute, and says which.
    assert_eq!(row["category"], json!("system"));
    assert_eq!(row["event"], json!("custom"));
    assert_eq!(row["link"], json!("/"));
}

#[tokio::test]
async fn a_written_notification_refuses_a_category_nobody_can_mute() {
    let t = test_app();
    let (status, _) = t
        .owner()
        .post(
            "/api/admin/notifications",
            json!({ "title": "Hello", "body": "there", "category": "not-a-bucket" }),
        )
        .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_written_notification_carries_the_image_the_admin_attached() {
    let t = test_app();

    let (status, _) = t
        .owner()
        .post(
            "/api/admin/notifications",
            json!({
                "title": "New poster",
                "body": "Have a look.",
                "imageUrl": "  /api/images/notif-aaaaaaaaaaaaaaaa-w1280.webp  ",
                "link": "  /  ",
                "target": "me",
            }),
        )
        .await;
    assert_eq!(status, StatusCode::OK);

    let (_, inbox) = t.owner().get("/api/notifications").await;
    let row = &inbox["notifications"][0];
    assert_eq!(
        row["imageUrl"],
        json!("/api/images/notif-aaaaaaaaaaaaaaaa-w1280.webp")
    );
    assert_eq!(row["link"], json!("/"));
}
