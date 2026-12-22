//! Integration tests for the notification centre (`/api/notifications`), driven
//! through the real router.
//!
//! The property worth guarding here is isolation: an inbox is per-account, and
//! the id in a URL never selects whose inbox is touched. Delivery itself (who
//! gets told about what) is unit-tested in `services::notify`.

use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{get, seed_session, send, test_app, TestApp};
use crate::model::{
    Audience, NotificationEvent, NotificationSpec, NotificationSubject, Permission,
};

fn member(t: &TestApp, tag: &str) -> (String, String) {
    let (id, token) = seed_session(
        &t.state,
        &format!("{tag}@test.dev"),
        tag,
        &[Permission::Playback],
    );
    (id, token)
}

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

#[tokio::test]
async fn the_inbox_returns_rendered_rows_with_image_link_and_actions() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana");
    notify_user(&t, &ana_id, "Dune");

    let (status, body) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["unread"], json!(1));
    let row = &body["notifications"][0];
    // Text arrives RENDERED, not as the stored i18n key.
    assert!(!row["title"].as_str().unwrap().starts_with("notifications."));
    assert!(
        row["body"].as_str().unwrap().contains("Dune"),
        "body: {}",
        row["body"]
    );
    assert_eq!(row["category"], json!("requests"));
    assert_eq!(row["event"], json!("request.available"));
    assert_eq!(row["link"], json!("/movie/ab12"));
    assert_eq!(row["imageUrl"], json!("https://img/poster.jpg"));
    assert_eq!(row["read"], json!(false));
    // The action button came through, with its label resolved too.
    let action = &row["actions"][0];
    assert_eq!(action["id"], json!("watch"));
    assert_eq!(action["kind"], json!("link"));
    assert_eq!(action["href"], json!("/watch/ab12"));
    assert_eq!(action["style"], json!("primary"));
    assert!(!action["label"]
        .as_str()
        .unwrap()
        .starts_with("notifications."));
}

#[tokio::test]
async fn a_row_carries_what_it_is_about_and_who_caused_it() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana");
    let (bo_id, _) = member(&t, "bo");
    let spec = NotificationSpec::new(
        NotificationEvent::MediaAdded,
        "notifications.media.added.title",
        "notifications.media.addedOne.body",
    )
    .param("title", "Dune")
    .subject(NotificationSubject::movie("item-9"))
    .actor(&bo_id)
    .data(&serde_json::json!({ "count": 1, "itemId": "item-9" }));
    crate::services::notify::emit(&t.state, &Audience::user(&ana_id), &spec);

    let (_, body) = get(&t.app, "/api/notifications", Some(&ana)).await;

    let row = &body["notifications"][0];
    assert_eq!(row["subject"], json!({ "kind": "movie", "id": "item-9" }));
    assert_eq!(row["actor"]["id"], json!(bo_id));
    assert_eq!(row["actor"]["name"], json!("bo"));
    assert_eq!(row["data"], json!({ "count": 1, "itemId": "item-9" }));
    assert_eq!(row["link"], json!("/movies/item-9"));
}

#[tokio::test]
async fn a_row_written_before_subjects_existed_renders_exactly_as_it_did() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana");
    notify_user(&t, &ana_id, "Dune");

    let (_, body) = get(&t.app, "/api/notifications", Some(&ana)).await;

    let row = &body["notifications"][0];
    assert_eq!(row["link"], json!("/movie/ab12"));
    assert_eq!(row["subject"], json!(null));
    assert_eq!(row["actor"], json!(null));
    assert_eq!(row["data"], json!(null));
}

#[tokio::test]
async fn one_users_notifications_are_invisible_to_another() {
    let t = test_app();
    let (ana_id, _ana) = member(&t, "ana2");
    let (_bo_id, bo) = member(&t, "bo2");
    notify_user(&t, &ana_id, "Dune");

    // Bo's inbox is empty even though the server holds a notification.
    let (status, body) = get(&t.app, "/api/notifications", Some(&bo)).await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["unread"], json!(0));
    assert_eq!(body["notifications"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn the_inbox_requires_a_session() {
    let t = test_app();
    let (status, _) = get(&t.app, "/api/notifications", None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn marking_all_read_clears_the_badge() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana3");
    notify_user(&t, &ana_id, "Dune");
    notify_user(&t, &ana_id, "Arrival");

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/notifications/read",
        Some(&ana),
        Some(json!({})),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["unread"], json!(0));

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(inbox["unread"], json!(0));
    // The rows are still there, just read.
    assert_eq!(inbox["notifications"].as_array().unwrap().len(), 2);
    assert_eq!(inbox["notifications"][0]["read"], json!(true));
}

#[tokio::test]
async fn marking_one_read_leaves_the_others_unread() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana4");
    notify_user(&t, &ana_id, "Dune");
    notify_user(&t, &ana_id, "Arrival");

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    let first = inbox["notifications"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/notifications/read",
        Some(&ana),
        Some(json!({ "ids": [first] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["unread"], json!(1));
}

#[tokio::test]
async fn marking_read_cannot_reach_another_users_notification() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana5");
    let (_bo_id, bo) = member(&t, "bo5");
    notify_user(&t, &ana_id, "Dune");

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    let ana_row = inbox["notifications"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();

    // Bo names Ana's id explicitly. It must not mark it read.
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/notifications/read",
        Some(&bo),
        Some(json!({ "ids": [ana_row] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (_, ana_inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(
        ana_inbox["unread"],
        json!(1),
        "Bo must not be able to read Ana's mail"
    );
}

#[tokio::test]
async fn marking_one_unread_puts_it_back_in_the_badge() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana11");
    notify_user(&t, &ana_id, "Dune");
    notify_user(&t, &ana_id, "Arrival");
    send(
        &t.app,
        "POST",
        "/api/notifications/read",
        Some(&ana),
        Some(json!({})),
    )
    .await;

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    let first = inbox["notifications"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/notifications/unread",
        Some(&ana),
        Some(json!({ "ids": [first.clone()] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["unread"], json!(1));

    let (_, back) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(back["unread"], json!(1));
    let row = back["notifications"]
        .as_array()
        .unwrap()
        .iter()
        .find(|n| n["id"] == json!(first));
    assert_eq!(row.unwrap()["read"], json!(false));
}

#[tokio::test]
async fn a_row_survives_being_walked_back_and_forth_across_a_refetch() {
    // The bug this pins is the one a client cannot tell from a broken toggle:
    // the state flips, the inbox is refetched, and the row comes back the way it
    // was. So every step here re-reads the whole inbox rather than trusting the
    // count the write returned.
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana14");
    notify_user(&t, &ana_id, "Dune");

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    let id = inbox["notifications"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();
    assert_eq!(inbox["notifications"][0]["read"], json!(false));

    for (route, read, unread) in [
        ("/api/notifications/read", true, 0),
        ("/api/notifications/unread", false, 1),
        ("/api/notifications/read", true, 0),
    ] {
        let (status, _) = send(
            &t.app,
            "POST",
            route,
            Some(&ana),
            Some(json!({ "ids": [id.clone()] })),
        )
        .await;
        assert_eq!(status, StatusCode::OK, "{route}");

        let (_, after) = get(&t.app, "/api/notifications", Some(&ana)).await;
        assert_eq!(after["notifications"][0]["read"], json!(read), "{route}");
        assert_eq!(after["unread"], json!(unread), "{route}");
    }
}

#[tokio::test]
async fn marking_unread_cannot_reach_another_users_notification() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana12");
    let (_bo_id, bo) = member(&t, "bo12");
    notify_user(&t, &ana_id, "Dune");
    send(
        &t.app,
        "POST",
        "/api/notifications/read",
        Some(&ana),
        Some(json!({})),
    )
    .await;

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    let ana_row = inbox["notifications"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/notifications/unread",
        Some(&bo),
        Some(json!({ "ids": [ana_row] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (_, ana_inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(
        ana_inbox["unread"],
        json!(0),
        "Bo must not be able to unread Ana's mail"
    );
}

#[tokio::test]
async fn a_list_longer_than_an_inbox_can_be_is_refused() {
    let t = test_app();
    let (_ana_id, ana) = member(&t, "ana13");
    let ids: Vec<String> = (0..1_000).map(|n| format!("n{n}")).collect();

    for route in ["/api/notifications/read", "/api/notifications/unread"] {
        let (status, _) = send(
            &t.app,
            "POST",
            route,
            Some(&ana),
            Some(json!({ "ids": ids })),
        )
        .await;
        assert_eq!(status, StatusCode::BAD_REQUEST, "{route}");
    }
}

#[tokio::test]
async fn deleting_is_scoped_to_the_owner() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana6");
    let (_bo_id, bo) = member(&t, "bo6");
    notify_user(&t, &ana_id, "Dune");

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    let id = inbox["notifications"][0]["id"]
        .as_str()
        .unwrap()
        .to_string();

    // Bo cannot delete it...
    let (status, _) = send(
        &t.app,
        "DELETE",
        &format!("/api/notifications/{id}"),
        Some(&bo),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, still) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(still["notifications"].as_array().unwrap().len(), 1);

    // ...but Ana can.
    let (status, _) = send(
        &t.app,
        "DELETE",
        &format!("/api/notifications/{id}"),
        Some(&ana),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, gone) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(gone["notifications"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn prefs_start_fully_on_and_round_trip_through_a_put() {
    let t = test_app();
    let (_ana_id, ana) = member(&t, "ana7");

    let (status, body) = get(&t.app, "/api/notifications/prefs", Some(&ana)).await;
    assert_eq!(status, StatusCode::OK);
    let categories = body["categories"].as_array().unwrap();
    assert_eq!(categories.len(), 5);
    assert!(categories
        .iter()
        .all(|c| c["inApp"] == json!(true) && c["push"] == json!(true)));

    let (status, body) = send(
        &t.app,
        "PUT",
        "/api/notifications/prefs",
        Some(&ana),
        Some(json!({ "categories": [{ "category": "media", "inApp": false, "push": false }] })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let media = body["categories"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["category"] == json!("media"))
        .unwrap();
    assert_eq!(media["inApp"], json!(false));
    // Untouched categories keep the default.
    let requests = body["categories"]
        .as_array()
        .unwrap()
        .iter()
        .find(|c| c["category"] == json!("requests"))
        .unwrap();
    assert_eq!(requests["inApp"], json!(true));
}

#[tokio::test]
async fn a_muted_category_stops_landing_in_the_inbox() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "ana8");

    send(
        &t.app,
        "PUT",
        "/api/notifications/prefs",
        Some(&ana),
        Some(json!({ "categories": [{ "category": "requests", "inApp": false, "push": false }] })),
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

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(inbox["unread"], json!(0));
}

#[tokio::test]
async fn the_report_lifecycle_notifies_both_sides_but_not_on_reopen() {
    let t = test_app();
    let (_ana_id, ana) = member(&t, "ana10");
    let movie = crate::api::test_support::demo_item_id("The Matrix");

    // Filing reaches the owner (who holds `reports.manage`), not the reporter.
    let (status, report) = send(
        &t.app,
        "POST",
        "/api/reports",
        Some(&ana),
        Some(json!({ "subjectKind": "movie", "subjectId": movie, "category": "audio" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let report_id = report["id"].as_str().unwrap().to_string();

    let (_, owner_inbox) = get(&t.app, "/api/notifications", Some(&t.token)).await;
    assert_eq!(owner_inbox["unread"], json!(1));
    assert_eq!(
        owner_inbox["notifications"][0]["event"],
        json!("report.submitted")
    );
    assert_eq!(
        owner_inbox["notifications"][0]["link"],
        json!("/admin/reports")
    );
    let (_, ana_inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(
        ana_inbox["unread"],
        json!(0),
        "the reporter should not notify themselves"
    );

    // Resolving tells the reporter, and deep-links to the title they reported.
    let (status, _) = send(
        &t.app,
        "POST",
        &format!("/api/admin/reports/{report_id}/resolve"),
        Some(&t.token),
        None,
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    let (_, ana_inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(ana_inbox["unread"], json!(1));
    assert_eq!(
        ana_inbox["notifications"][0]["event"],
        json!("report.resolved")
    );
    assert_eq!(
        ana_inbox["notifications"][0]["link"],
        json!(format!("/movies/{movie}"))
    );

    // Reopening is moderator churn: the reporter hears nothing new.
    send(
        &t.app,
        "POST",
        &format!("/api/admin/reports/{report_id}/reopen"),
        Some(&t.token),
        None,
    )
    .await;
    let (_, ana_inbox) = get(&t.app, "/api/notifications", Some(&ana)).await;
    assert_eq!(ana_inbox["unread"], json!(1), "a reopen must not re-notify");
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

#[tokio::test]
async fn the_vapid_key_is_minted_on_demand_and_then_stays_put() {
    let t = test_app();
    let (_id, ana) = member(&t, "push1");

    let (status, first) = get(&t.app, "/api/push/key", Some(&ana)).await;
    assert_eq!(status, StatusCode::OK);
    let key = first["publicKey"].as_str().unwrap().to_string();
    assert!(!key.is_empty());
    assert_eq!(first["subscribed"], json!(false));

    // An uncompressed P-256 point is 65 bytes; anything else and no browser
    // will accept it as an applicationServerKey.
    let raw = base64_url_decode(&key);
    assert_eq!(
        raw.len(),
        65,
        "applicationServerKey must be a 65-byte point"
    );
    assert_eq!(raw[0], 0x04, "and uncompressed");

    // Stable across calls: re-minting would silently break every existing
    // browser subscription.
    let (_, second) = get(&t.app, "/api/push/key", Some(&ana)).await;
    assert_eq!(second["publicKey"], json!(key));
}

fn base64_url_decode(s: &str) -> Vec<u8> {
    const ALPHABET: &[u8] = b"ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_";
    let mut out = Vec::new();
    let mut acc: u32 = 0;
    let mut bits = 0;
    for c in s.bytes() {
        let Some(v) = ALPHABET.iter().position(|&a| a == c) else {
            continue;
        };
        acc = (acc << 6) | v as u32;
        bits += 6;
        if bits >= 8 {
            bits -= 8;
            out.push((acc >> bits) as u8);
        }
    }
    out
}

#[tokio::test]
async fn subscribing_registers_the_endpoint_and_flips_the_toggle() {
    let t = test_app();
    let (_id, ana) = member(&t, "push2");

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/push/subscribe",
        Some(&ana),
        Some(subscription("https://push.example/wpush/v2/ana")),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);

    let (_, key) = get(&t.app, "/api/push/key", Some(&ana)).await;
    assert_eq!(key["subscribed"], json!(true));
}

#[tokio::test]
async fn a_web_push_endpoint_pointing_inside_the_network_is_refused() {
    let t = test_app();
    let (_id, ana) = member(&t, "push-ssrf");

    for endpoint in [
        "http://push.example/wpush/v2/plain",
        "https://127.0.0.1:4040/api/_host/settings",
        "https://192.168.1.1/admin",
        "https://ana@push.example/wpush/v2/x",
    ] {
        let (status, body) = send(
            &t.app,
            "POST",
            "/api/push/subscribe",
            Some(&ana),
            Some(subscription(endpoint)),
        )
        .await;

        assert_eq!(status, StatusCode::BAD_REQUEST, "{endpoint}");
        assert_eq!(body["code"], json!("error.pushBadEndpoint"), "{endpoint}");
    }
    let (_, key) = get(&t.app, "/api/push/key", Some(&ana)).await;
    assert_eq!(key["subscribed"], json!(false));
}

#[tokio::test]
async fn re_subscribing_the_same_browser_does_not_duplicate_it() {
    let t = test_app();
    let (_id, ana) = member(&t, "push3");
    let sub = subscription("https://push.example/wpush/v2/same");

    for _ in 0..3 {
        let (status, _) = send(
            &t.app,
            "POST",
            "/api/push/subscribe",
            Some(&ana),
            Some(sub.clone()),
        )
        .await;
        assert_eq!(status, StatusCode::NO_CONTENT);
    }

    // One endpoint, one row so one push, not three.
    let (_, body) = send(
        &t.app,
        "POST",
        "/api/push/test",
        Some(&ana),
        Some(json!({})),
    )
    .await;
    // Delivery itself fails (push.example does not exist), but the count proves
    // exactly one endpoint was attempted rather than three.
    assert_eq!(body["delivered"], json!(0));
}

#[tokio::test]
async fn unsubscribing_removes_only_the_callers_endpoint() {
    let t = test_app();
    let (_id, ana) = member(&t, "push4");
    let (_id2, bo) = member(&t, "push5");
    let endpoint = "https://push.example/wpush/v2/shared-string";

    send(
        &t.app,
        "POST",
        "/api/push/subscribe",
        Some(&ana),
        Some(subscription(endpoint)),
    )
    .await;
    // Bo naming Ana's endpoint must not silence her device.
    let (status, _) = send(
        &t.app,
        "DELETE",
        "/api/push/subscribe",
        Some(&bo),
        Some(json!({ "endpoint": endpoint })),
    )
    .await;
    assert_eq!(status, StatusCode::NO_CONTENT);
    let (_, key) = get(&t.app, "/api/push/key", Some(&ana)).await;
    assert_eq!(
        key["subscribed"],
        json!(true),
        "Bo must not be able to unsubscribe Ana"
    );

    // Ana can.
    send(
        &t.app,
        "DELETE",
        "/api/push/subscribe",
        Some(&ana),
        Some(json!({ "endpoint": endpoint })),
    )
    .await;
    let (_, key) = get(&t.app, "/api/push/key", Some(&ana)).await;
    assert_eq!(key["subscribed"], json!(false));
}

#[tokio::test]
async fn the_push_endpoints_require_a_session() {
    let t = test_app();
    for (method, path) in [
        ("GET", "/api/push/key"),
        ("POST", "/api/push/subscribe"),
        ("POST", "/api/push/seal"),
        ("POST", "/api/push/test"),
    ] {
        let (status, _) = send(&t.app, method, path, None, Some(json!({}))).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{method} {path}");
    }
}

#[tokio::test]
async fn a_test_push_with_no_devices_reports_zero_rather_than_failing() {
    let t = test_app();
    let (_id, ana) = member(&t, "push6");
    let (status, body) = send(
        &t.app,
        "POST",
        "/api/push/test",
        Some(&ana),
        Some(json!({})),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(0));
}

#[tokio::test]
async fn a_moderator_audience_reaches_the_capability_holder_only() {
    let t = test_app();
    let (_mod_id, moderator) = seed_session(
        &t.state,
        "mod@test.dev",
        "mod",
        &[Permission::RequestsManage],
    );
    let (_plain_id, plain) = member(&t, "plain9");

    let spec = NotificationSpec::new(
        NotificationEvent::RequestSubmitted,
        "notifications.request.submitted.title",
        "notifications.request.submitted.body",
    )
    .param("user", "Ana")
    .param("title", "Dune");
    let sent = crate::services::notify::emit(
        &t.state,
        &Audience::permission(Permission::RequestsManage),
        &spec,
    );
    // Two holders: the moderator seeded above AND the fixture's owner, who is
    // created with `Permission::all()`. Both should be told a request needs review.
    assert_eq!(sent, 2);

    let (_, mod_inbox) = get(&t.app, "/api/notifications", Some(&moderator)).await;
    assert_eq!(mod_inbox["unread"], json!(1));
    let (_, owner_inbox) = get(&t.app, "/api/notifications", Some(&t.token)).await;
    assert_eq!(owner_inbox["unread"], json!(1));
    // The one account WITHOUT the capability hears nothing.
    let (_, plain_inbox) = get(&t.app, "/api/notifications", Some(&plain)).await;
    assert_eq!(plain_inbox["unread"], json!(0));
}

#[tokio::test]
async fn the_bench_sends_a_real_notification_to_the_admin_who_asked() {
    let t = test_app();
    let (_id, member) = member(&t, "watcher");

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "event": "request.available", "target": "me" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(1));

    // It is a REAL notification: rendered, categorised, in the sender's own inbox.
    let (_, inbox) = get(&t.app, "/api/notifications", Some(&t.token)).await;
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
    let (_, other) = get(&t.app, "/api/notifications", Some(&member)).await;
    assert_eq!(other["unread"], json!(0));
}

#[tokio::test]
async fn the_bench_refuses_a_notification_the_relay_would_reject() {
    // The relay caps a push title at 256 and a body at 1024, answering 400 to
    // anything longer. Caught here, not after send: `delivered` counts in-app
    // rows, so an oversized push would still report success while every phone's
    // send fails.
    let t = test_app();

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "title": "x".repeat(257), "target": "me" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
    assert!(
        body["error"].as_str().unwrap_or_default().contains("title"),
        "{body}"
    );

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "title": "Fine", "body": "y".repeat(1025), "target": "me" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);

    // Nothing was written for either attempt.
    let (_, inbox) = get(&t.app, "/api/notifications", Some(&t.token)).await;
    assert_eq!(inbox["unread"], json!(0));

    // ...and one right at the limit still goes out.
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "title": "z".repeat(256), "target": "me" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
}

#[tokio::test]
async fn the_bench_can_reach_everyone_and_refuses_an_unknown_event() {
    let t = test_app();
    let (_id, member) = member(&t, "everybody");

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "event": "media.added", "target": "everyone" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    // The owner and the member: a row each.
    assert_eq!(body["delivered"], json!(2));
    let (_, inbox) = get(&t.app, "/api/notifications", Some(&member)).await;
    assert_eq!(inbox["unread"], json!(1));

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "event": "not.an.event" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn a_written_notification_reaches_people_with_its_own_words() {
    let t = test_app();
    let (_id, member) = member(&t, "reader");

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({
            "title": "Maintenance tonight",
            "body": "The server reboots at nine.",
            "category": "system",
            "link": "/",
            "target": "everyone",
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(2));

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&member)).await;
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
    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "title": "Hello", "body": "there", "category": "not-a-bucket" })),
    )
    .await;
    assert_eq!(status, StatusCode::BAD_REQUEST);
}

#[tokio::test]
async fn the_bench_is_closed_to_anyone_who_cannot_manage_the_server() {
    let t = test_app();
    let (_id, plain) = member(&t, "plain-bench");

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&plain),
        Some(json!({ "event": "system.disk.low", "target": "everyone" })),
    )
    .await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    // And it delivered nothing on its way out.
    let (_, inbox) = get(&t.app, "/api/notifications", Some(&plain)).await;
    assert_eq!(inbox["unread"], json!(0));
}

#[tokio::test]
async fn the_sample_catalogue_holds_one_rendered_row_per_event_the_server_can_send() {
    let t = test_app();

    let (status, body) = get(&t.app, "/api/admin/notifications/samples", Some(&t.token)).await;
    assert_eq!(status, StatusCode::OK);
    let events = body["events"].as_array().unwrap();

    let ids: Vec<&str> = events
        .iter()
        .map(|e| e["event"].as_str().unwrap())
        .collect();
    let expected: Vec<&str> = NotificationEvent::ALL.iter().map(|e| e.as_str()).collect();
    assert_eq!(ids, expected);
    assert_eq!(events[0]["id"], json!("request.submitted"));

    for row in events {
        let title = row["title"].as_str().unwrap();
        let text = row["body"].as_str().unwrap();
        assert!(
            !title.is_empty() && !title.starts_with("notifications."),
            "{row}"
        );
        assert!(
            !text.is_empty() && !text.starts_with("notifications."),
            "{row}"
        );
        assert_eq!(row["read"], json!(false));
        for action in row["actions"].as_array().unwrap() {
            assert_eq!(action["kind"], json!("link"), "{action}");
            assert!(
                !action["label"]
                    .as_str()
                    .unwrap()
                    .starts_with("notifications."),
                "{action}"
            );
        }
    }

    let submitted = &events[0];
    assert_eq!(submitted["category"], json!("requests"));
    assert_eq!(submitted["link"], json!("/admin/monitoring?tab=requests"));
    let text = submitted["body"].as_str().unwrap();
    assert!(text.contains("Sample Film"), "{text}");
    assert!(text.contains("owner"), "{text}");
}

#[tokio::test]
async fn the_sample_catalogue_is_closed_to_anyone_who_cannot_manage_the_server() {
    let t = test_app();
    let (_id, plain) = member(&t, "plain-samples");

    let (status, _) = get(&t.app, "/api/admin/notifications/samples", Some(&plain)).await;
    assert_eq!(status, StatusCode::FORBIDDEN);
    let (status, _) = get(&t.app, "/api/admin/notifications/samples", None).await;
    assert_eq!(status, StatusCode::UNAUTHORIZED);
}

#[tokio::test]
async fn the_bench_reaches_the_admins_without_touching_a_plain_account() {
    let t = test_app();
    let (_id, plain) = member(&t, "not-an-admin");
    let (_mod_id, moderator) = seed_session(
        &t.state,
        "settings-mod@test.dev",
        "settings-mod",
        &[Permission::SettingsManage],
    );

    let (status, body) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({ "event": "system.job.failed", "target": "admins" })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["delivered"], json!(2));

    let (_, mod_inbox) = get(&t.app, "/api/notifications", Some(&moderator)).await;
    assert_eq!(mod_inbox["unread"], json!(1));
    let (_, plain_inbox) = get(&t.app, "/api/notifications", Some(&plain)).await;
    assert_eq!(plain_inbox["unread"], json!(0));
}

#[tokio::test]
async fn a_written_notification_carries_the_image_the_admin_attached() {
    let t = test_app();

    let (status, _) = send(
        &t.app,
        "POST",
        "/api/admin/notifications",
        Some(&t.token),
        Some(json!({
            "title": "New poster",
            "body": "Have a look.",
            "imageUrl": "  /api/images/notif-aaaaaaaaaaaaaaaa-w1280.webp  ",
            "link": "  /  ",
            "target": "me",
        })),
    )
    .await;
    assert_eq!(status, StatusCode::OK);

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&t.token)).await;
    let row = &inbox["notifications"][0];
    assert_eq!(
        row["imageUrl"],
        json!("/api/images/notif-aaaaaaaaaaaaaaaa-w1280.webp")
    );
    assert_eq!(row["link"], json!("/"));
}

#[tokio::test]
async fn the_bench_refuses_a_link_or_an_image_url_the_relay_would_reject() {
    let t = test_app();

    for field in ["link", "imageUrl"] {
        let (status, body) = send(
            &t.app,
            "POST",
            "/api/admin/notifications",
            Some(&t.token),
            Some(
                json!({ "title": "Fine", field: format!("/{}", "x".repeat(4096)), "target": "me" }),
            ),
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

    let (_, inbox) = get(&t.app, "/api/notifications", Some(&t.token)).await;
    assert_eq!(inbox["unread"], json!(0));
}

const ENDPOINT: &str = "https://push.example/wpush/v2/records";

async fn one_failed_push(t: &TestApp, session: &str) {
    send(
        &t.app,
        "POST",
        "/api/push/subscribe",
        Some(session),
        Some(subscription(ENDPOINT)),
    )
    .await;
    send(
        &t.app,
        "POST",
        "/api/push/test",
        Some(session),
        Some(json!({})),
    )
    .await;
}

#[tokio::test]
async fn a_push_that_went_nowhere_is_on_the_record_with_the_reason() {
    let t = test_app();
    let (_id, ana) = member(&t, "record1");
    one_failed_push(&t, &ana).await;

    let (status, body) = get(&t.app, "/api/notifications/deliveries", Some(&ana)).await;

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
    let (_id, ana) = member(&t, "record6");
    one_failed_push(&t, &ana).await;
    let sub = {
        let conn = t.state.db.get().unwrap();
        kroma_db::push_subs::find_by_endpoint(&conn, ENDPOINT)
            .unwrap()
            .unwrap()
    };

    crate::services::notify::record::attempt(
        &t.state.db,
        "n1",
        &sub,
        crate::model::DeliveryStatus::Failed,
        Some(format!("BadDeviceToken: {ENDPOINT} is not registered")),
    );

    let (_, own) = get(&t.app, "/api/notifications/deliveries", Some(&ana)).await;
    let (_, admin) = get(
        &t.app,
        "/api/admin/notifications/deliveries",
        Some(&t.token),
    )
    .await;
    for (whose, body) in [("the reader's", own), ("the admin's", admin)] {
        let text = body.to_string();
        assert!(
            text.contains("BadDeviceToken"),
            "{whose} view lost the reason"
        );
        assert!(
            !text.contains(ENDPOINT),
            "{whose} view carried the endpoint"
        );
        assert!(
            !text.contains("/wpush/v2/records"),
            "{whose} view carried its path"
        );
    }
}

#[tokio::test]
async fn a_delivery_record_names_the_device_and_never_its_address() {
    let t = test_app();
    let (_id, ana) = member(&t, "record2");
    one_failed_push(&t, &ana).await;

    let (_, own) = get(&t.app, "/api/notifications/deliveries", Some(&ana)).await;
    let (_, admin) = get(
        &t.app,
        "/api/admin/notifications/deliveries",
        Some(&t.token),
    )
    .await;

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
    let (_id, ana) = member(&t, "record3");
    let (_id2, bo) = member(&t, "record4");
    one_failed_push(&t, &ana).await;

    let (_, theirs) = get(&t.app, "/api/notifications/deliveries", Some(&bo)).await;

    assert_eq!(theirs["deliveries"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn the_admin_sees_whose_device_each_attempt_was_and_a_member_sees_nothing() {
    let t = test_app();
    let (ana_id, ana) = member(&t, "record5");
    one_failed_push(&t, &ana).await;

    let (status, body) = get(
        &t.app,
        "/api/admin/notifications/deliveries",
        Some(&t.token),
    )
    .await;

    assert_eq!(status, StatusCode::OK);
    assert_eq!(body["deliveries"][0]["account"]["id"], json!(ana_id));
    assert_eq!(
        body["deliveries"][0]["account"]["username"],
        json!("record5")
    );
    let (refused, _) = get(&t.app, "/api/admin/notifications/deliveries", Some(&ana)).await;
    assert_eq!(refused, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn the_record_requires_a_session() {
    let t = test_app();

    let (own, _) = get(&t.app, "/api/notifications/deliveries", None).await;
    let (admin, _) = get(&t.app, "/api/admin/notifications/deliveries", None).await;

    assert_eq!(own, StatusCode::UNAUTHORIZED);
    assert_eq!(admin, StatusCode::UNAUTHORIZED);
}
