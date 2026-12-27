use std::time::Duration;

use serde_json::{Value, json};

use super::*;
use crate::api::test_support::{TestApp, test_app};

const MODULE: &str = "tv.kroma.notes";

type Delivered = tokio::sync::mpsc::UnboundedReceiver<(String, String, Value)>;

fn listening_module(t: &TestApp) -> Delivered {
    let (tell, delivered) = tokio::sync::mpsc::unbounded_channel();
    let app = axum::Router::new().route(
        "/_event/{topic}",
        axum::routing::post(
            move |axum::extract::Path(topic): axum::extract::Path<String>,
                  headers: axum::http::HeaderMap,
                  axum::Json(body): axum::Json<Value>| async move {
                let bearer = headers["authorization"].to_str().unwrap().to_string();
                tell.send((topic, bearer, body)).unwrap();
            },
        ),
    );
    t.supervisor.stand_in(MODULE, app);
    delivered
}

fn subscribed(module_id: &str, topic: &str) -> Arc<Subscriptions> {
    let subs = Arc::new(Subscriptions::default());
    subs.set(module_id, [topic.to_string()].into());
    subs
}

async fn first(delivered: &mut Delivered) -> (String, String, Value) {
    tokio::time::timeout(Duration::from_secs(10), delivered.recv())
        .await
        .expect("nothing was delivered")
        .unwrap()
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_module_receives_the_event_it_asked_for_with_its_own_token() {
    let t = test_app();
    let mut delivered = listening_module(&t);
    deliver(
        t.state.clone(),
        t.supervisor.clone(),
        subscribed(MODULE, "note.added"),
    );

    t.state
        .events
        .publish_value(json!({ "type": "note.added", "id": "n1" }));

    let (topic, bearer, body) = first(&mut delivered).await;
    assert_eq!(topic, "note.added");
    assert_eq!(
        bearer,
        format!("Bearer {}", t.supervisor.port_token(MODULE))
    );
    assert_eq!(body, json!({ "type": "note.added", "id": "n1" }));
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn an_event_addressed_to_one_user_never_reaches_a_module() {
    let t = test_app();
    let mut delivered = listening_module(&t);
    deliver(
        t.state.clone(),
        t.supervisor.clone(),
        subscribed(MODULE, "note.added"),
    );

    t.state
        .events
        .publish_value_to("someone", json!({ "type": "note.added", "id": "private" }));
    t.state
        .events
        .publish_value(json!({ "type": "note.added", "id": "public" }));

    let (_, _, body) = first(&mut delivered).await;
    let another = tokio::time::timeout(Duration::from_millis(300), delivered.recv()).await;
    assert_eq!(body["id"], "public");
    assert!(another.is_err());
}

#[tokio::test(flavor = "multi_thread", worker_threads = 2)]
async fn a_module_that_does_not_run_or_answer_does_not_stop_the_next_event() {
    let t = test_app();
    let mut delivered = listening_module(&t);
    let subs = subscribed(MODULE, "note.added");
    for silent in ["tv.kroma.stopped", "tv.kroma.gone"] {
        subs.set(silent, ["note.removed".to_string()].into());
    }
    t.supervisor
        .stand_in("tv.kroma.gone", axum::Router::new());
    let gone = t.supervisor.endpoint_of("tv.kroma.gone").unwrap();
    std::fs::remove_file(&gone.socket).unwrap();
    deliver(t.state.clone(), t.supervisor.clone(), subs);

    t.state
        .events
        .publish_value(json!({ "type": "note.removed", "id": "n1" }));
    t.state
        .events
        .publish_value(json!({ "type": "note.added", "id": "n2" }));

    let (_, _, body) = first(&mut delivered).await;
    assert_eq!(body["id"], "n2");
}

#[tokio::test]
async fn a_bus_read_too_late_goes_on_with_what_it_still_holds() {
    let t = test_app();
    let mut bus = t.state.events.subscribe();
    for n in 0..600 {
        t.state
            .events
            .publish_value(json!({ "type": "note.added", "n": n }));
    }

    let envelope = next(&mut bus).await.unwrap();

    let read: Value = serde_json::from_str(envelope.payload_for_modules().unwrap()).unwrap();
    assert!(read["n"].as_u64().unwrap() > 0);
}

#[tokio::test]
async fn an_event_nobody_subscribed_to_is_dropped_and_a_closed_bus_ends_the_delivery() {
    let t = test_app();
    let mut bus = t.state.events.subscribe();
    t.state
        .events
        .publish_value(json!({ "type": "note.added", "id": "n1" }));
    let (tell, closing) = tokio::sync::broadcast::channel::<Envelope>(1);
    tell.send(next(&mut bus).await.unwrap()).unwrap();
    drop(tell);

    let ended = until_closed(closing, t.supervisor.clone(), Arc::default());

    let ended = tokio::time::timeout(Duration::from_secs(10), ended).await;
    assert!(ended.is_ok());
}

#[test]
fn an_event_goes_to_whoever_asked_for_its_type() {
    let subs = Subscriptions::default();
    subs.set("tv.kroma.notes", ["item.added".to_string()].into());

    let to = deliveries(r#"{"type":"item.added","id":"x"}"#, &subs);

    assert_eq!(
        to,
        vec![("tv.kroma.notes".to_string(), "item.added".to_string())]
    );
}

#[test]
fn an_event_nobody_asked_for_goes_nowhere() {
    let subs = Subscriptions::default();
    subs.set("tv.kroma.notes", ["item.added".to_string()].into());

    assert!(deliveries(r#"{"type":"playback.progress"}"#, &subs).is_empty());
}

#[test]
fn an_event_with_no_type_is_addressable_by_nothing() {
    let subs = Subscriptions::default();
    subs.set("m", ["item.added".to_string()].into());

    assert!(deliveries(r#"{"id":"x"}"#, &subs).is_empty());
    assert!(deliveries("not json", &subs).is_empty());
    assert!(deliveries(r#"{"type":7}"#, &subs).is_empty());
}

#[test]
fn two_subscribers_are_two_deliveries() {
    let subs = Subscriptions::default();
    subs.set("a", ["item.added".to_string()].into());
    subs.set("b", ["item.added".to_string()].into());

    let mut to = deliveries(r#"{"type":"item.added"}"#, &subs);
    to.sort();

    assert_eq!(to.len(), 2);
    assert_eq!(to[0].1, "item.added");
}
