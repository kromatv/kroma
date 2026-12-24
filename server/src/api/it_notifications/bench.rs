use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{TestApp, test_app};
use crate::model::{NotificationEvent, Permission};

use super::unread;

async fn bench(t: &TestApp, body: serde_json::Value) -> (StatusCode, serde_json::Value) {
    t.owner().post("/api/admin/notifications", body).await
}

#[tokio::test]
async fn the_bench_sends_a_real_notification_to_the_admin_who_asked() {
    let t = test_app();
    let (_id, member) = t.member("watcher");

    let (status, body) = bench(&t, json!({ "event": "request.available", "target": "me" })).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(1));

    // It is a REAL notification: rendered, categorised, in the sender's own inbox.
    let (_, inbox) = t.owner().get("/api/notifications").await;
    assert_eq!(inbox["unread"], json!(1));
    let row = &inbox["notifications"][0];
    assert_eq!(row["event"], json!("request.available"));
    assert_eq!(row["category"], json!("requests"));
    assert!(!row["title"].as_str().unwrap().starts_with("notifications."));
    // A test button must never leave a live "Approve" behind: actions only link.
    for action in row["actions"].as_array().unwrap() {
        assert_eq!(action["kind"], json!("link"), "action: {action}");
    }

    // "Me" means me. Nobody else's inbox was touched.
    assert_eq!(unread(&t, &member).await, json!(0));
}

#[tokio::test]
async fn the_bench_refuses_a_notification_the_relay_would_reject() {
    // The relay caps a push title at 256 and a body at 1024, answering 400 to
    // anything longer. Caught here, not after send: `delivered` counts in-app
    // rows, so an oversized push would still report success while every phone's
    // send fails.
    let t = test_app();
    let titled = |title: String| json!({ "title": title, "target": "me" });
    let long_body = json!({ "title": "Fine", "body": "y".repeat(1025), "target": "me" });

    let (long_title, body) = bench(&t, titled("x".repeat(257))).await;
    let (too_much, _) = bench(&t, long_body).await;

    assert_eq!([long_title, too_much], [StatusCode::BAD_REQUEST; 2]);
    assert!(
        body["error"].as_str().unwrap_or_default().contains("title"),
        "{body}"
    );
    assert_eq!(unread(&t, &t.token).await, json!(0));

    let (at_the_limit, _) = bench(&t, titled("z".repeat(256))).await;
    assert_eq!(at_the_limit, StatusCode::OK);
}

#[tokio::test]
async fn the_bench_can_reach_everyone_and_refuses_an_unknown_event() {
    let t = test_app();
    let (_id, member) = t.member("everybody");

    let (status, body) = bench(&t, json!({ "event": "media.added", "target": "everyone" })).await;
    assert_eq!(status, StatusCode::OK);
    // The owner and the member: a row each.
    assert_eq!(body["delivered"], json!(2));
    assert_eq!(unread(&t, &member).await, json!(1));

    let (status, _) = bench(&t, json!({ "event": "not.an.event" })).await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_bench_is_closed_to_anyone_who_cannot_manage_the_server() {
    let t = test_app();
    let (_id, plain) = t.member("plain-bench");

    let (status, _) = t
        .signed_in(&plain)
        .post(
            "/api/admin/notifications",
            json!({ "event": "system.disk.low", "target": "everyone" }),
        )
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    // And it delivered nothing on its way out.
    assert_eq!(unread(&t, &plain).await, json!(0));
}

async fn samples(t: &TestApp) -> Vec<serde_json::Value> {
    let (status, mut body) = t.owner().get("/api/admin/notifications/samples").await;
    assert_eq!(status, StatusCode::OK);
    serde_json::from_value(body["events"].take()).unwrap()
}

fn is_rendered(text: &serde_json::Value) -> bool {
    let text = text.as_str().unwrap();
    !text.is_empty() && !text.starts_with("notifications.")
}

#[tokio::test]
async fn the_sample_catalogue_holds_one_row_per_event_the_server_can_send() {
    let t = test_app();

    let events = samples(&t).await;

    let ids: Vec<&str> = events
        .iter()
        .map(|e| e["event"].as_str().unwrap())
        .collect();
    let expected: Vec<&str> = NotificationEvent::ALL.iter().map(|e| e.as_str()).collect();
    assert_eq!(ids, expected);
    let submitted = &events[0];
    assert_eq!(submitted["id"], json!("request.submitted"));
    assert_eq!(submitted["category"], json!("requests"));
    assert_eq!(submitted["link"], json!("/admin/monitoring?tab=requests"));
    let text = submitted["body"].as_str().unwrap();
    assert!(
        text.contains("Sample Film") && text.contains("owner"),
        "{text}"
    );
}

#[tokio::test]
async fn every_sample_is_rendered_and_only_links() {
    let t = test_app();

    for row in samples(&t).await {
        assert!(
            is_rendered(&row["title"]) && is_rendered(&row["body"]),
            "{row}"
        );
        assert_eq!(row["read"], json!(false));
        for action in row["actions"].as_array().unwrap() {
            assert_eq!(action["kind"], json!("link"), "{action}");
            assert!(is_rendered(&action["label"]), "{action}");
        }
    }
}

#[tokio::test]
async fn the_sample_catalogue_is_closed_to_anyone_who_cannot_manage_the_server() {
    let t = test_app();
    let (_id, plain) = t.member("plain-samples");

    let (status, _) = t
        .signed_in(&plain)
        .get("/api/admin/notifications/samples")
        .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = t.signed_out().get("/api/admin/notifications/samples").await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn the_bench_reaches_the_admins_without_touching_a_plain_account() {
    let t = test_app();
    let (_id, plain) = t.member("not-an-admin");
    let (_mod_id, moderator) = t.account("settings-mod", &[Permission::SettingsManage]);

    let (status, body) = bench(
        &t,
        json!({ "event": "system.job.failed", "target": "admins" }),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(2));

    assert_eq!(unread(&t, &moderator).await, json!(1));
    assert_eq!(unread(&t, &plain).await, json!(0));
}

#[tokio::test]
async fn the_bench_refuses_a_link_or_an_image_url_the_relay_would_reject() {
    let t = test_app();

    for field in ["link", "imageUrl"] {
        let (status, body) = bench(
            &t,
            json!({ "title": "Fine", field: format!("/{}", "x".repeat(4096)), "target": "me" }),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{field}");
        assert!(
            body["error"]
                .as_str()
                .unwrap_or_default()
                .contains("too long"),
            "{body}"
        );
    }

    assert_eq!(unread(&t, &t.token).await, json!(0));
}
