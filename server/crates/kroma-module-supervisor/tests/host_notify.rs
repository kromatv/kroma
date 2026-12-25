//! The `/_host/notify` callback: a module sends the notification types its manifest declares.

use axum::http::StatusCode;
use kroma_module_host::testing::StubHost;
use serde_json::json;

mod test_support;

use test_support::Modules;
use test_support::settings::refusal;

const TORRENTS: &str = "tv.kroma.torrents";

fn installed(tag: &str) -> Modules {
    Modules::new(tag).installed(
        TORRENTS,
        "notifications",
        json!([{
            "type": format!("{TORRENTS}/stalled"),
            "category": "downloads",
            "titleKey": "stalled.title",
            "bodyKey": "stalled.body",
        }]),
    )
}

fn notice(name: &str) -> String {
    json!({
        "audience": { "kind": "everyone" },
        "spec": { "event": "custom", "type": format!("{TORRENTS}/{name}") }
    })
    .to_string()
}

#[tokio::test]
async fn a_module_sends_the_notification_type_it_declares() {
    let modules = installed("notify-declared");
    let host = StubHost::new();
    let token = modules.token(TORRENTS);

    let answered = modules
        .post_to(
            host.clone(),
            "/_host/notify",
            Some(&token),
            notice("stalled"),
        )
        .await;

    assert_eq!(answered, (StatusCode::OK, r#"{"sent":1}"#.to_string()));
    assert_eq!(
        host.notifications()[0].1.module_type.as_deref(),
        Some("tv.kroma.torrents/stalled")
    );
}

#[tokio::test]
async fn a_type_the_manifest_does_not_declare_is_refused_and_named() {
    let modules = installed("notify-undeclared");
    let host = StubHost::new();
    let token = modules.token(TORRENTS);

    let (status, body) = modules
        .post_to(
            host.clone(),
            "/_host/notify",
            Some(&token),
            notice("finished"),
        )
        .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(
        refusal(&body).contains("\"tv.kroma.torrents/finished\""),
        "{body}"
    );
    assert!(host.notifications().is_empty());
}
