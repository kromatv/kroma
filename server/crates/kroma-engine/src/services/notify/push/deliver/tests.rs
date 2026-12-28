use kroma_module_host::HostCtx;
use kroma_push::webpush::VapidKey;
use serde_json::json;

use super::*;
use crate::services::notify::push::credentials::{credentials, keys_for};
use crate::services::notify::push::test_support::notification;
use crate::services::notify::push::{is_subscribed, public_key, send_behind, APNS_KEY_ID, APNS_KEY_P8};
use crate::services::notify::push::{APNS_TEAM_ID, VAPID_PRIVATE_KEY};

use std::net::TcpStream;
use std::sync::{mpsc, Arc, Mutex};
use std::time::Instant;

use kroma_db::push_subs::{self, NewSubscription};
use kroma_domain::{DeliveryStatus, NotificationDelivery, PushTransport};
use kroma_http::{fake, Response};
use kroma_requests::testing::{reply, serve};

struct FakeService {
    endpoint: String,
    hits: Arc<Mutex<usize>>,
}

impl FakeService {
    fn answering(status: u16) -> Self {
        Self::answering_with(status, String::new())
    }

    fn answering_with(status: u16, body: String) -> Self {
        Self::listening("abc", move |stream, _| {
            reply(stream, status, body.as_bytes())
        })
    }

    fn quoting_the_address(status: u16) -> Self {
        Self::listening(ADDRESS, move |stream, endpoint| {
            let body = format!("BadDeviceToken: {endpoint} is not registered");
            reply(stream, status, body.as_bytes());
        })
    }

    fn hanging_up() -> Self {
        Self::listening("abc", |_, _| {})
    }

    fn listening(address: &str, answer: impl Fn(&TcpStream, &str) + Send + 'static) -> Self {
        let address = format!("/push/{address}");
        let hits = Arc::new(Mutex::new(0usize));
        let seen = Arc::clone(&hits);
        let base = serve(move |stream, asked| {
            *seen.lock().unwrap() += 1;
            let host = asked.header("host").unwrap_or_default();
            answer(stream, &format!("http://{host}{}", asked.target));
        });
        let endpoint = base + &address;
        Self { endpoint, hits }
    }

    fn hits(&self) -> usize {
        *self.hits.lock().unwrap()
    }
}

const ADDRESS: &str = "gAAAAABk7Qd3rL9device-token";

fn state_with_endpoint(
    endpoint: &str,
    transport: PushTransport,
    keys: bool,
) -> (crate::state::SharedState, String) {
    let state = crate::test_support::test_state();
    public_key(&state).unwrap();
    let user = kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[])
        .unwrap()
        .id;
    let (p256dh, auth) = if keys {
        (
            Some(VapidKey::generate().public_base64url()),
            Some("MDEyMzQ1Njc4OWFiY2RlZg".to_string()),
        )
    } else {
        (None, None)
    };
    push_subs::upsert_subscription(
        &state.db,
        &NewSubscription {
            id: "sub-1".into(),
            user_id: user.clone(),
            transport,
            endpoint: endpoint.to_string(),
            p256dh,
            auth,
            device: Some("Firefox".into()),
            seal_key: None,
        },
        1,
    )
    .unwrap();
    (state, user)
}

fn push(state: &crate::state::SharedState, user: &str) -> usize {
    let note = notification(NotificationCategory::Requests);
    deliver(state, &sender(state), user, &note)
}

fn subscription_count(state: &crate::state::SharedState, user: &str) -> usize {
    let conn = state.db.get().unwrap();
    push_subs::subscriptions_for_user(&conn, user)
        .unwrap()
        .len()
}

#[test]
fn a_push_the_service_accepts_is_counted() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    let sent = push(&state, &user);
    assert_eq!(sent, 1);
    assert_eq!(service.hits(), 1);
    assert_eq!(
        subscription_count(&state, &user),
        1,
        "a working endpoint is kept"
    );
}

#[test]
fn a_request_keeps_its_own_headers_and_content_type() {
    let service = crate::test_support::recording_server::RecordingServer::replying(200, "");
    let header = |name: &str, value: &str| (name.to_string(), value.to_string());
    let request = kroma_push::PushRequest {
        url: service.base().to_string(),
        headers: vec![
            header("Content-Type", "application/json"),
            header("apns-topic", "tv.kroma.app"),
        ],
        body: b"{}".to_vec(),
        http2: true,
    };

    send(&request).unwrap();

    let asked = &service.requests()[0];
    assert_eq!(asked.header("content-type"), Some("application/json"));
    assert_eq!(asked.header("apns-topic"), Some("tv.kroma.app"));
    assert_eq!(asked.body, "{}");
}

#[test]
fn an_endpoint_the_browser_retired_is_dropped_on_the_spot() {
    for gone in [404u16, 410] {
        let service = FakeService::answering(gone);
        let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
        assert_eq!(push(&state, &user), 0);
        assert_eq!(
            subscription_count(&state, &user),
            0,
            "{gone} should retire the endpoint"
        );
    }
}

#[test]
fn a_service_having_a_bad_night_never_costs_the_reader_their_registration() {
    let service = FakeService::answering(500);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    for attempt in 1..=push_subs::MAX_FAILURES + 2 {
        assert_eq!(push(&state, &user), 0);
        assert_eq!(
            subscription_count(&state, &user),
            1,
            "dropped after {attempt}"
        );
    }
}

#[test]
fn a_rate_limited_push_is_not_the_devices_fault_either() {
    let service = FakeService::answering(429);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    let note = notification(NotificationCategory::Media);

    for _ in 0..push_subs::MAX_FAILURES + 2 {
        assert_eq!(deliver(&state, &sender(&state), &user, &note), 0);
    }
    assert_eq!(subscription_count(&state, &user), 1);
}

#[test]
fn an_endpoint_that_keeps_being_refused_is_still_retired() {
    let service = FakeService::answering(400);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    for attempt in 1..push_subs::MAX_FAILURES {
        assert_eq!(push(&state, &user), 0);
        assert_eq!(
            subscription_count(&state, &user),
            1,
            "dropped after only {attempt}"
        );
    }
    assert_eq!(push(&state, &user), 0);
    assert_eq!(subscription_count(&state, &user), 0);
}

#[test]
fn a_refusal_the_server_could_not_count_leaves_the_device_registered() {
    let service = FakeService::answering(400);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    state.sql(
        "CREATE TRIGGER uncounted BEFORE UPDATE OF failures ON push_subscriptions \
         BEGIN SELECT RAISE(ABORT, 'uncounted'); END;",
    );

    let sent = push(&state, &user);

    assert_eq!((sent, service.hits()), (0, 1));
    assert_eq!(subscription_count(&state, &user), 1);
}

#[test]
fn a_success_forgives_the_failures_before_it() {
    let failing = FakeService::answering(500);
    let (state, user) = state_with_endpoint(&failing.endpoint, PushTransport::WebPush, true);
    push(&state, &user);
    push(&state, &user);

    let ok = FakeService::answering(201);
    state
        .db
        .execute(
            "UPDATE push_subscriptions SET endpoint = ?1 WHERE id = 'sub-1'",
            [&ok.endpoint],
        )
        .unwrap();
    assert_eq!(push(&state, &user), 1);

    let failures: i64 = state
        .db
        .value(
            "SELECT failures FROM push_subscriptions WHERE id = 'sub-1'",
            [],
        )
        .unwrap();
    assert_eq!(failures, 0, "a delivery must reset the streak");
}

#[test]
fn a_transport_we_cannot_speak_yet_is_left_alone() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::Apns, true);
    assert_eq!(push(&state, &user), 0);
    assert_eq!(service.hits(), 0, "nothing should have been sent");
    assert_eq!(
        subscription_count(&state, &user),
        1,
        "the device stays registered"
    );
}

#[test]
fn a_web_push_row_without_its_keys_fails_that_endpoint_only() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, false);
    assert_eq!(push(&state, &user), 0);
    assert_eq!(service.hits(), 0);
}

#[test]
fn a_database_the_server_cannot_reach_costs_a_push_and_nothing_more() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    let sender = sender(&state);
    let held: Vec<_> = (0..16).map(|_| state.db.get().unwrap()).collect();
    std::fs::remove_dir_all(&state.config.data_dir).unwrap();

    let note = notification(NotificationCategory::Requests);
    assert_eq!(deliver(&state, &sender, &user, &note), 0);
    assert_eq!(service.hits(), 0, "nothing was sent");
    assert!(!is_subscribed(&state, &user));
    drop(held);
}

#[test]
fn no_endpoints_means_no_work_at_all() {
    let state = crate::test_support::test_state();
    let user = kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[])
        .unwrap()
        .id;
    let note = notification(NotificationCategory::Media);
    assert_eq!(deliver(&state, &sender(&state), &user, &note), 0);
    assert!(!is_subscribed(&state, &user));
}

#[test]
fn endpoints_without_a_usable_key_are_skipped_rather_than_re_keyed() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    assert!(is_subscribed(&state, &user));

    for broken in ["", "not-a-base64url-key"] {
        state.set_settings(std::collections::BTreeMap::from([(
            VAPID_PRIVATE_KEY.to_string(),
            json!(broken),
        )]));
        assert!(
            keys_for(&credentials(&state)).web.is_none(),
            "{broken:?} must not be usable"
        );
        assert_eq!(push(&state, &user), 0);
        assert_eq!(service.hits(), 0);
        assert_eq!(
            subscription_count(&state, &user),
            1,
            "the endpoint is not the problem"
        );
    }
}

#[test]
#[expect(
    clippy::disallowed_methods,
    reason = "opens and drops one connection to the test's own fake service on loopback"
)]
fn a_caller_that_says_nothing_is_not_counted_as_a_push() {
    let service = FakeService::answering(201);
    let addr = service.endpoint.trim_start_matches("http://");
    let addr = addr.split('/').next().unwrap();
    drop(TcpStream::connect(addr).expect("connect"));

    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    assert_eq!(
        push(&state, &user),
        1,
        "the silent caller must not have consumed the listener"
    );
    assert_eq!(service.hits(), 1);
}

fn records(state: &crate::state::SharedState, user: &str) -> Vec<NotificationDelivery> {
    let conn = state.db.get().unwrap();
    kroma_db::notification_deliveries::deliveries_for_user(&conn, user, 50).unwrap()
}

#[test]
fn a_push_the_service_accepts_is_written_down_against_its_device() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    push(&state, &user);

    let written = records(&state, &user);
    assert_eq!(written.len(), 1);
    assert_eq!(written[0].status, DeliveryStatus::Sent);
    assert_eq!(written[0].device.as_deref(), Some("Firefox"));
    assert_eq!(written[0].notification_id.as_deref(), Some("n1"));
    assert_eq!(written[0].error, None);
}

#[test]
fn a_retired_endpoint_leaves_a_record_its_own_deletion_cannot_take() {
    let service = FakeService::answering(410);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    push(&state, &user);

    let written = records(&state, &user);
    assert_eq!(written.len(), 1);
    assert_eq!(written[0].status, DeliveryStatus::Gone);
    assert_eq!(subscription_count(&state, &user), 0);
}

#[test]
fn a_refusal_is_written_down_in_the_services_own_words() {
    let service = FakeService::answering(400);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    push(&state, &user);

    let written = records(&state, &user);
    assert_eq!(written[0].status, DeliveryStatus::Failed);
    assert!(
        written[0]
            .error
            .as_deref()
            .unwrap_or_default()
            .contains("400"),
        "{:?}",
        written[0].error
    );
}

#[test]
fn a_transport_this_server_cannot_speak_says_so_rather_than_nothing() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::Apns, true);

    push(&state, &user);

    let written = records(&state, &user);
    assert_eq!(written[0].status, DeliveryStatus::Failed);
    assert_eq!(
        written[0].error.as_deref(),
        Some("no credentials for this transport on this server")
    );
}

#[test]
fn a_service_that_quotes_the_address_back_does_not_get_it_written_down() {
    let service = FakeService::quoting_the_address(400);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    push(&state, &user);

    let written = records(&state, &user);
    let said = written[0].error.as_deref().unwrap_or_default();
    assert!(said.contains("BadDeviceToken"), "{said}");
    assert!(!said.contains(ADDRESS), "{said}");
    assert!(!said.contains(&service.endpoint), "{said}");
}

#[test]
fn a_web_push_endpoint_on_a_private_address_is_never_contacted() {
    crate::infra::reach::test_reach::refuse_private();
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    let sent = push(&state, &user);

    assert_eq!(sent, 0);
    assert_eq!(service.hits(), 0);
    let said = records(&state, &user)[0].error.clone().unwrap_or_default();
    assert!(said.contains("not a public internet address"), "{said}");
}

#[test]
fn a_push_service_answer_longer_than_any_service_sends_is_refused_unread() {
    let service = FakeService::answering_with(400, "x".repeat(1 << 20));
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    push(&state, &user);

    let written = records(&state, &user);
    let said = written[0].error.as_deref().unwrap_or_default();
    assert_eq!(written[0].status, DeliveryStatus::Failed);
    assert!(said.starts_with("curl exit 63"), "{said}");
}

#[test]
fn a_web_push_endpoint_that_never_answers_is_dropped_after_repeated_failures() {
    let service = FakeService::hanging_up();
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    for _ in 0..push_subs::MAX_FAILURES {
        push(&state, &user);
    }

    assert_eq!(subscription_count(&state, &user), 0);
}

#[test]
fn an_apple_device_apples_first_address_does_not_know_is_told_at_its_second() {
    let (first, second) = ("https://api.push.apple.com", "https://api.sandbox.push.apple.com");
    fake::serve(first, Arc::new(|_| Response::new(400, r#"{"reason":"BadDeviceToken"}"#)));
    fake::serve(second, Arc::new(|_| Response::new(200, Vec::new())));
    let (state, user) = state_with_endpoint("device-token", PushTransport::Apns, false);
    state.set_settings(std::collections::BTreeMap::from([
        (APNS_KEY_P8.to_string(), json!(crate::test_support::test_apns_key_p8())),
        (APNS_KEY_ID.to_string(), json!("ABC1234567")),
        (APNS_TEAM_ID.to_string(), json!("TEAM123456")),
    ]));

    let told_at_the_second = push(&state, &user);
    fake::serve(second, Arc::new(|_| Response::new(400, r#"{"reason":"TopicDisallowed"}"#)));
    let refused_by_both = push(&state, &user);
    [first, second].iter().for_each(|address| fake::stop(address));

    assert_eq!((told_at_the_second, refused_by_both), (1, 0));
    assert_eq!(subscription_count(&state, &user), 1);
}

#[test]
fn a_phone_is_kept_however_often_apple_does_not_answer() {
    let (state, user) = state_with_endpoint("device-token", PushTransport::Apns, false);
    let phone = &push_subs::subscriptions_for_user(&state.db.get().unwrap(), &user).unwrap()[0];

    for _ in 0..push_subs::MAX_FAILURES {
        unanswered(&state.db, phone, &anyhow::anyhow!("timed out"));
    }

    assert_eq!(subscription_count(&state, &user), 1);
}

#[test]
fn a_delivery_past_its_deadline_contacts_no_more_endpoints() {
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    let note = notification(NotificationCategory::Requests);

    let delivery = Delivery {
        user_id: &user,
        notification: &note,
        deadline: Instant::now(),
    };

    let sent = deliver_until(&Outbox::of(&state), &sender(&state), &delivery);

    assert_eq!((sent, service.hits()), (0, 0));
    assert_eq!(records(&state, &user)[0].status, DeliveryStatus::Failed);
    assert_eq!(subscription_count(&state, &user), 1);
}

fn answering_once_told(told: mpsc::Receiver<()>) -> String {
    let base = serve(move |stream, _| {
        told.recv().expect("told to answer");
        reply(stream, 201, b"");
    });
    format!("{base}/push/abc")
}

#[test]
fn a_push_sent_behind_lets_its_caller_go_before_the_service_answers() {
    let (tell, told) = mpsc::channel();
    let endpoint = answering_once_told(told);
    let (state, user) = state_with_endpoint(&endpoint, PushTransport::WebPush, true);
    let pushes = vec![(user.clone(), notification(NotificationCategory::Requests))];

    let pushing = send_behind(&state, pushes).expect("a thread of its own");
    let while_waiting = records(&state, &user);
    tell.send(()).unwrap();
    pushing.join().unwrap();

    assert!(while_waiting.is_empty());
    let written = records(&state, &user);
    assert_eq!(written.len(), 1);
    assert_eq!(written[0].status, DeliveryStatus::Sent);
}
