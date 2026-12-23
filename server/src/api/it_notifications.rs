//! Integration tests for the notification centre (`/api/notifications`), driven
//! through the real router.
//!
//! The property worth guarding here is isolation: an inbox is per-account, and
//! the id in a URL never selects whose inbox is touched. Delivery itself (who
//! gets told about what) is unit-tested in `services::notify`.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{test_app, TestApp};
use crate::model::{
    Audience, NotificationEvent, NotificationSpec, NotificationSubject, Permission,
};

mod bench;
mod deliveries;
mod inbox;
mod marking;
mod prefs;
mod push;
mod written;

fn notify_user(t: &TestApp, user_id: &str, title: &str) {
    let spec = NotificationSpec::new(
        NotificationEvent::RequestAvailable,
        "notifications.request.available.title",
        "notifications.request.available.body",
    )
    .param("title", title)
    .link("/movie/ab12")
    .image(Some("https://img/poster.jpg".into()))
    .action(crate::model::ActionSpec {
        id: "watch".into(),
        label_key: "notifications.action.watch".into(),
        kind: crate::model::ActionKind::Link,
        href: "/watch/ab12".into(),
        method: None,
        style: crate::model::ActionStyle::Primary,
        verb: None,
    });
    let sent = crate::services::notify::emit(&t.state, &Audience::user(user_id), &spec);
    assert_eq!(sent, 1, "notification should have been delivered");
}

async fn inbox(t: &TestApp, session: &str) -> serde_json::Value {
    let (status, inbox) = t.signed_in(session).get("/api/notifications").await;
    assert_eq!(status, StatusCode::OK);
    inbox
}

async fn unread(t: &TestApp, session: &str) -> serde_json::Value {
    inbox(t, session).await["unread"].take()
}

// A real browser subscription shape (the RFC 8291 example keys serve as
// well-formed values; nothing here is actually sent anywhere).
fn subscription(endpoint: &str) -> serde_json::Value {
    json!({
        "transport": "webpush",
        "endpoint": endpoint,
        "p256dh": "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
        "auth": "BTBZMqHH6r4Tts7J_aSIgg",
        "device": "Firefox on Mac",
    })
}
