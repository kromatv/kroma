use axum::http::StatusCode;
use serde_json::json;

use crate::api::test_support::{installed_module, send, test_app};

#[tokio::test]
async fn a_module_cannot_publish_a_cast_order() {
    let t = test_app();
    let module = installed_module(&t, "tv.kroma.bridge", "");
    let mut bus = t.state.events.subscribe();
    let order = json!({
        "topic": "cast.command",
        "payload": { "receiverId": "tv-1", "seq": 999_999, "command": { "type": "pause" } },
    });

    let (status, _) = send(
        &t.seam,
        "POST",
        "/api/_host/events",
        Some(&module),
        Some(order),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(bus.try_recv().is_err());
}

#[tokio::test]
async fn a_module_cannot_address_a_core_frame_to_one_person() {
    let t = test_app();
    let module = installed_module(&t, "tv.kroma.bridge", "");
    let mut bus = t.state.events.subscribe();
    let stop = json!({
        "userId": "ana",
        "topic": "playback.terminate",
        "payload": { "sessionId": "s-1" },
    });

    let (status, _) = send(
        &t.seam,
        "POST",
        "/api/_host/events_to",
        Some(&module),
        Some(stop),
    )
    .await;

    assert_eq!(status, StatusCode::FORBIDDEN);
    assert!(bus.try_recv().is_err());
}

#[tokio::test]
async fn a_module_publishes_its_own_topic_and_the_request_updates() {
    let t = test_app();
    let module = installed_module(&t, "tv.kroma.bridge", "");
    let mut bus = t.state.events.subscribe();

    for topic in ["download.completed", "request.updated"] {
        let event = json!({ "topic": topic, "payload": { "id": "d-1" } });
        let (status, _) = send(
            &t.seam,
            "POST",
            "/api/_host/events",
            Some(&module),
            Some(event),
        )
        .await;

        assert_eq!(status, StatusCode::NO_CONTENT, "{topic}");
        let published = bus.try_recv().expect("published");
        assert!(published.payload_unrouted().contains(topic), "{topic}");
    }
}
