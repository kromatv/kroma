use super::*;

#[tokio::test]
async fn a_module_cannot_subscribe_another_module_to_the_bus() {
    let t = crate::api::test_support::test_app();
    let intruder = t.supervisor.port_token("tv.kroma.intruder");
    let subs = Arc::new(Subscriptions::default());
    let app = routes(t.supervisor, subs.clone()).with_state(t.state);
    let req = axum::http::Request::builder()
        .method("POST")
        .uri("/_host/register-events")
        .header("authorization", format!("Bearer {intruder}"))
        .header("content-type", "application/json")
        .body(axum::body::Body::from(
            serde_json::json!({ "moduleId": "tv.kroma.notes", "topics": ["a"] }).to_string(),
        ))
        .unwrap();

    let status = tower::ServiceExt::oneshot(app, req).await.unwrap().status();

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert!(subs.wanting("a").is_empty());
}

async fn register_via_route(subs: Arc<Subscriptions>, body: serde_json::Value) -> StatusCode {
    let t = crate::api::test_support::test_app();
    let app = routes(t.supervisor, subs).with_state(t.state);
    let req = axum::http::Request::builder()
        .method("POST")
        .uri("/_host/register-events")
        .header("authorization", "Bearer test-host-token")
        .header("content-type", "application/json")
        .body(axum::body::Body::from(body.to_string()))
        .unwrap();
    tower::ServiceExt::oneshot(app, req).await.unwrap().status()
}

#[tokio::test]
async fn a_module_registers_its_topics_over_the_callback() {
    let subs = Arc::new(Subscriptions::default());

    let status = register_via_route(
        subs.clone(),
        serde_json::json!({ "moduleId": "tv.kroma.notes", "topics": ["item.added"] }),
    )
    .await;

    assert_eq!(status, StatusCode::NO_CONTENT);
    assert_eq!(
        subs.wanting("item.added"),
        vec!["tv.kroma.notes".to_string()]
    );
}

#[tokio::test]
async fn the_callback_refuses_a_caller_with_no_host_token() {
    let subs = Arc::new(Subscriptions::default());
    let t = crate::api::test_support::test_app();
    let app = routes(t.supervisor, subs.clone()).with_state(t.state);
    let req = axum::http::Request::builder()
        .method("POST")
        .uri("/_host/register-events")
        .header("content-type", "application/json")
        .body(axum::body::Body::from(
            serde_json::json!({ "moduleId": "m", "topics": ["a"] }).to_string(),
        ))
        .unwrap();

    let status = tower::ServiceExt::oneshot(app, req).await.unwrap().status();

    assert_eq!(status, StatusCode::UNAUTHORIZED);
    assert!(subs.wanting("a").is_empty());
}

#[test]
fn a_module_gets_the_topics_it_asked_for_and_no_others() {
    let subs = Subscriptions::default();

    subs.set("tv.kroma.notes", ["item.added".to_string()].into());

    assert_eq!(
        subs.wanting("item.added"),
        vec!["tv.kroma.notes".to_string()]
    );
    assert!(subs.wanting("playback.progress").is_empty());
}

#[test]
fn re_registering_replaces_rather_than_adds() {
    let subs = Subscriptions::default();
    subs.set("m", ["a".to_string(), "b".to_string()].into());

    subs.set("m", ["b".to_string()].into());

    assert!(subs.wanting("a").is_empty());
    assert_eq!(subs.wanting("b"), vec!["m".to_string()]);
}

#[test]
fn registering_nothing_unsubscribes() {
    let subs = Subscriptions::default();
    subs.set("m", ["a".to_string()].into());

    subs.set("m", HashSet::new());

    assert!(!subs.any());
    assert!(subs.wanting("a").is_empty());
}

#[test]
fn two_modules_can_want_the_same_topic() {
    let subs = Subscriptions::default();
    subs.set("a", ["item.added".to_string()].into());
    subs.set("b", ["item.added".to_string()].into());

    let mut wanting = subs.wanting("item.added");
    wanting.sort();

    assert_eq!(wanting, vec!["a".to_string(), "b".to_string()]);
}
