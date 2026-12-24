use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::test_app;
use crate::model::{Audience, NotificationEvent, NotificationSpec};

fn in_app(prefs: &serde_json::Value, category: &str) -> serde_json::Value {
    let categories = prefs["categories"].as_array().unwrap();
    let named = categories.iter().find(|c| c["category"] == json!(category));
    named.unwrap()["inApp"].clone()
}

#[tokio::test]
async fn prefs_start_fully_on_and_round_trip_through_a_put() {
    let t = test_app();
    let (_, ana) = t.member("ana7");
    let muted = json!({ "category": "media", "inApp": false, "push": false });

    let (read, first) = t.signed_in(&ana).get("/api/notifications/prefs").await;
    let (saved, after) = t
        .signed_in(&ana)
        .put("/api/notifications/prefs", json!({ "categories": [muted] }))
        .await;

    assert_eq!([read, saved], [StatusCode::OK; 2]);
    let categories = first["categories"].as_array().unwrap();
    assert_eq!(categories.len(), 5);
    let on = json!(true);
    assert!(
        categories
            .iter()
            .all(|c| c["inApp"] == on && c["push"] == on)
    );
    assert_eq!(in_app(&after, "media"), json!(false));
    assert_eq!(in_app(&after, "requests"), json!(true));
}

#[tokio::test]
async fn a_muted_category_stops_landing_in_the_inbox() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana8");

    t.signed_in(&ana)
        .put(
            "/api/notifications/prefs",
            json!({ "categories": [{ "category": "requests", "inApp": false, "push": false }] }),
        )
        .await;

    // Same spec as everywhere else, but this user muted `requests`.
    let spec = NotificationSpec::new(
        NotificationEvent::RequestAvailable,
        "notifications.request.available.title",
        "notifications.request.available.body",
    );
    let sent = crate::services::notify::emit(&t.state, &Audience::user(&ana_id), &spec);
    assert_eq!(sent, 0);

    let (_, inbox) = t.signed_in(&ana).get("/api/notifications").await;
    assert_eq!(inbox["unread"], json!(0));
}
