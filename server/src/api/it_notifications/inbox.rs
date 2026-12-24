use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{TestApp, test_app};
use crate::model::{
    Audience, NotificationEvent, NotificationSpec, NotificationSubject, Permission,
};

use super::{inbox, notify_user, unread};

#[tokio::test]
async fn the_inbox_returns_rendered_rows_with_image_link_and_actions() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    notify_user(&t, &ana_id, "Dune");

    let body = inbox(&t, &ana).await;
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
    assert!(
        !action["label"]
            .as_str()
            .unwrap()
            .starts_with("notifications.")
    );
}

#[tokio::test]
async fn a_row_carries_what_it_is_about_and_who_caused_it() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana");
    let (bo_id, _) = t.member("bo");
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

    let body = inbox(&t, &ana).await;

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
    let (ana_id, ana) = t.member("ana");
    notify_user(&t, &ana_id, "Dune");

    let body = inbox(&t, &ana).await;

    let row = &body["notifications"][0];
    assert_eq!(row["link"], json!("/movie/ab12"));
    assert_eq!(row["subject"], json!(null));
    assert_eq!(row["actor"], json!(null));
    assert_eq!(row["data"], json!(null));
}

#[tokio::test]
async fn one_users_notifications_are_invisible_to_another() {
    let t = test_app();
    let (ana_id, _ana) = t.member("ana2");
    let (_bo_id, bo) = t.member("bo2");
    notify_user(&t, &ana_id, "Dune");

    // Bo's inbox is empty even though the server holds a notification.
    let body = inbox(&t, &bo).await;
    assert_eq!(body["unread"], json!(0));
    assert_eq!(body["notifications"].as_array().unwrap().len(), 0);
}

#[tokio::test]
async fn the_inbox_and_the_records_of_what_was_sent_require_a_session() {
    let t = test_app();

    for route in [
        "notifications",
        "notifications/deliveries",
        "admin/notifications/deliveries",
    ] {
        let (status, _) = t.signed_out().get(&format!("/api/{route}")).await;
        assert_eq!(status, StatusCode::UNAUTHORIZED, "{route}");
    }
}

#[tokio::test]
async fn deleting_is_scoped_to_the_owner() {
    let t = test_app();
    let (ana_id, ana) = t.member("ana6");
    let (_, bo) = t.member("bo6");
    notify_user(&t, &ana_id, "Dune");
    let hers = inbox(&t, &ana).await["notifications"][0]["id"].take();
    let route = format!("/api/notifications/{}", hers.as_str().unwrap());

    for (whose, left) in [(&bo, 1), (&ana, 0)] {
        let (status, _) = t.signed_in(whose).delete(&route).await;

        assert_eq!(status, StatusCode::NO_CONTENT);
        let after = inbox(&t, &ana).await;
        assert_eq!(after["notifications"].as_array().unwrap().len(), left);
    }
}

async fn file_a_report(t: &TestApp, reporter: &str, movie: &str) -> String {
    let report = json!({ "subjectKind": "movie", "subjectId": movie, "category": "audio" });
    let (status, filed) = t.signed_in(reporter).post("/api/reports", report).await;
    assert_eq!(status, StatusCode::OK);
    format!("/api/admin/reports/{}", filed["id"].as_str().unwrap())
}

fn event_and_link(inbox: &serde_json::Value) -> [&serde_json::Value; 2] {
    let row = &inbox["notifications"][0];
    [&row["event"], &row["link"]]
}

#[tokio::test]
async fn a_report_is_told_to_the_admins_and_its_end_to_the_reporter() {
    let t = test_app();
    let (_, ana) = t.member("ana10");
    let movie = crate::api::test_support::demo_item_id("The Matrix");

    let report = file_a_report(&t, &ana, &movie).await;

    let admins = inbox(&t, &t.token).await;
    assert_eq!(
        event_and_link(&admins),
        ["report.submitted", "/admin/reports"]
    );
    assert_eq!(
        unread(&t, &ana).await,
        json!(0),
        "the reporter told themselves"
    );

    let (status, _) = t.owner().post(&format!("{report}/resolve"), None).await;

    assert_eq!(status, StatusCode::OK);
    let told = inbox(&t, &ana).await;
    let title = format!("/movies/{movie}");
    assert_eq!(event_and_link(&told), ["report.resolved", title.as_str()]);

    t.owner().post(&format!("{report}/reopen"), None).await;
    assert_eq!(unread(&t, &ana).await, json!(1), "a reopen told them again");
}

#[tokio::test]
async fn a_moderator_audience_reaches_the_capability_holder_only() {
    let t = test_app();
    let (_mod_id, moderator) = t.account("mod", &[Permission::RequestsManage]);
    let (_plain_id, plain) = t.member("plain9");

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

    for (whose, heard) in [(&moderator, 1), (&t.token, 1), (&plain, 0)] {
        assert_eq!(unread(&t, whose).await, json!(heard));
    }
}
