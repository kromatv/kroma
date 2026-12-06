use axum::http::StatusCode;
use kroma_module_host::testing::StubHost;

mod test_support;

use test_support::{FABRIC, Modules};

const NOTES: &str = "tv.kroma.notes";

fn host() -> StubHost {
    StubHost::new().with_core_topics(&["cast.command"])
}

fn event(topic: &str) -> String {
    format!(r#"{{ "topic": "{topic}", "payload": {{}} }}"#)
}

fn addressed(topic: &str) -> String {
    format!(r#"{{ "userId": "u1", "topic": "{topic}", "payload": {{}} }}"#)
}

#[tokio::test]
async fn a_module_may_not_publish_an_event_the_core_owns() {
    let modules = Modules::new("host-events-core").declaring(NOTES, None);
    let token = modules.token(NOTES);

    let (status, body) = modules
        .post_to(host(), "/_host/events", Some(&token), event("cast.command"))
        .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(body.contains("cast.command"));
}

#[tokio::test]
async fn a_module_may_not_send_one_account_an_event_the_core_owns() {
    let modules = Modules::new("host-events-core-to").declaring(NOTES, None);
    let token = modules.token(NOTES);

    let (status, _) = modules
        .post_to(host(), "/_host/events_to", Some(&token), addressed("cast.command"))
        .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
}

#[tokio::test]
async fn a_module_publishes_its_own_topics() {
    let modules = Modules::new("host-events-own").declaring(NOTES, None);
    let token = modules.token(NOTES);

    let (everyone, _) = modules
        .post_to(host(), "/_host/events", Some(&token), event("notes.saved"))
        .await;
    let (one, _) = modules
        .post_to(host(), "/_host/events_to", Some(&token), addressed("notes.saved"))
        .await;

    assert_eq!(everyone, StatusCode::NO_CONTENT);
    assert_eq!(one, StatusCode::NO_CONTENT);
}

#[tokio::test]
async fn the_host_itself_may_publish_a_core_topic() {
    let modules = Modules::new("host-events-fabric");

    let (status, _) = modules
        .post_to(host(), "/_host/events", Some(FABRIC), event("cast.command"))
        .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
}
