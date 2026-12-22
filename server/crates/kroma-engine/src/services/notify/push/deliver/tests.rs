use kroma_module_host::HostCtx;
use kroma_push::webpush::VapidKey;
use serde_json::json;

use super::*;
use crate::services::notify::push::credentials::{credentials, keys_for};
use crate::services::notify::push::test_support::notification;
use crate::services::notify::push::{is_subscribed, public_key, send_behind, VAPID_PRIVATE_KEY};

use std::io::{BufRead, BufReader, Read, Write};
use std::net::TcpListener;
use std::sync::{mpsc, Arc, Mutex};
use std::thread;
use std::time::Instant;

use kroma_db::push_subs::{self, NewSubscription};
use kroma_domain::{DeliveryStatus, NotificationDelivery, PushTransport};

struct FakeService {
    endpoint: String,
    hits: Arc<Mutex<usize>>,
}

fn drain_request(stream: &std::net::TcpStream) -> bool {
    let Ok(clone) = stream.try_clone() else {
        return false;
    };
    let mut reader = BufReader::new(clone);
    let mut line = String::new();
    if reader.read_line(&mut line).unwrap_or(0) == 0 {
        return false;
    }
    let mut len = 0usize;
    loop {
        let mut header = String::new();
        if reader.read_line(&mut header).unwrap_or(0) == 0 || header == "\r\n" {
            break;
        }
        if let Some(v) = header.to_ascii_lowercase().strip_prefix("content-length:") {
            len = v.trim().parse().unwrap_or(0);
        }
    }
    if len > 0 {
        let mut body = vec![0u8; len];
        let _ = reader.read_exact(&mut body);
    }
    true
}

impl FakeService {
    fn answering(status: u16) -> Self {
        Self::answering_with(status, String::new())
    }

    fn answering_with(status: u16, body: String) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
        let port = listener.local_addr().unwrap().port();
        let hits = Arc::new(Mutex::new(0usize));
        let counter = Arc::clone(&hits);

        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
                if !drain_request(&stream) {
                    continue;
                }
                *counter.lock().unwrap() += 1;
                let resp = format!(
                    "HTTP/1.1 {status} X\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
                let _ = stream.write_all(resp.as_bytes());
                let _ = stream.flush();
            }
        });

        Self {
            endpoint: format!("http://127.0.0.1:{port}/push/abc"),
            hits,
        }
    }

    // A service that answers by quoting the request back, which APNs and FCM
    // both do in their own words when they refuse a token.
    fn quoting_the_address(status: u16) -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
        let port = listener.local_addr().unwrap().port();
        let endpoint = format!("http://127.0.0.1:{port}/push/{ADDRESS}");
        let hits = Arc::new(Mutex::new(0usize));
        let counter = Arc::clone(&hits);
        let quoted = endpoint.clone();

        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(mut stream) = stream else { break };
                if !drain_request(&stream) {
                    continue;
                }
                *counter.lock().unwrap() += 1;
                let body = format!("BadDeviceToken: {quoted} is not registered");
                let resp = format!(
                    "HTTP/1.1 {status} X\r\nContent-Length: {}\r\nConnection: close\r\n\r\n{body}",
                    body.len()
                );
                let _ = stream.write_all(resp.as_bytes());
                let _ = stream.flush();
            }
        });

        Self { endpoint, hits }
    }

    fn hanging_up() -> Self {
        let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
        let port = listener.local_addr().unwrap().port();
        let hits = Arc::new(Mutex::new(0usize));
        let counter = Arc::clone(&hits);

        std::thread::spawn(move || {
            for stream in listener.incoming() {
                let Ok(stream) = stream else { break };
                if drain_request(&stream) {
                    *counter.lock().unwrap() += 1;
                }
            }
        });

        Self {
            endpoint: format!("http://127.0.0.1:{port}/push/abc"),
            hits,
        }
    }

    fn hits(&self) -> usize {
        *self.hits.lock().unwrap()
    }
}

// Long enough to be an address and distinctive enough that finding it in a
// stored row means it came from the endpoint.
const ADDRESS: &str = "gAAAAABk7Qd3rL9device-token";

fn state_with_endpoint(
    endpoint: &str,
    transport: PushTransport,
    keys: bool,
) -> (crate::state::SharedState, String) {
    let state = crate::test_support::test_state();
    // Mint a real key: `deliver` refuses to send without one.
    public_key(&state).unwrap();
    let user = kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[])
        .unwrap()
        .id;
    // A subscriber's p256dh is a P-256 public point, the same shape as a
    // VAPID public key, so one can stand in for the other.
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
    let sent = deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );
    assert_eq!(sent, 1);
    assert_eq!(service.hits(), 1);
    assert_eq!(
        subscription_count(&state, &user),
        1,
        "a working endpoint is kept"
    );
}

#[test]
fn an_endpoint_the_browser_retired_is_dropped_on_the_spot() {
    for gone in [404u16, 410] {
        let service = FakeService::answering(gone);
        let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
        assert_eq!(
            deliver(
                &state,
                &sender(&state),
                &user,
                &notification(NotificationCategory::Requests)
            ),
            0
        );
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
    let note = notification(NotificationCategory::Requests);

    for attempt in 1..=push_subs::MAX_FAILURES + 2 {
        assert_eq!(deliver(&state, &sender(&state), &user, &note), 0);
        assert_eq!(
            subscription_count(&state, &user),
            1,
            "dropped after {attempt}"
        );
    }
}

#[test]
fn a_rate_limited_push_is_not_the_devices_fault_either() {
    // `digest::run` announces every followed show in one pass, so a big scan
    // earns the relay's 429s in bulk.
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
    // A 400 is about THIS request reaching THIS endpoint, so an endpoint
    // that answers it forever is dead in every way except saying so.
    let service = FakeService::answering(400);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    let note = notification(NotificationCategory::Requests);

    for attempt in 1..push_subs::MAX_FAILURES {
        assert_eq!(deliver(&state, &sender(&state), &user, &note), 0);
        assert_eq!(
            subscription_count(&state, &user),
            1,
            "dropped after only {attempt}"
        );
    }
    assert_eq!(deliver(&state, &sender(&state), &user, &note), 0);
    assert_eq!(subscription_count(&state, &user), 0);
}

#[test]
fn a_refusal_the_server_could_not_count_leaves_the_device_registered() {
    let service = FakeService::answering(400);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    let note = notification(NotificationCategory::Requests);

    state
        .db
        .get()
        .unwrap()
        .execute_batch(
            "CREATE TRIGGER uncounted BEFORE UPDATE OF failures ON push_subscriptions \
             BEGIN SELECT RAISE(ABORT, 'uncounted'); END;",
        )
        .unwrap();

    let sent = deliver(&state, &sender(&state), &user, &note);

    assert_eq!((sent, service.hits()), (0, 1));
    assert_eq!(subscription_count(&state, &user), 1);
}

#[test]
fn a_success_forgives_the_failures_before_it() {
    let failing = FakeService::answering(500);
    let (state, user) = state_with_endpoint(&failing.endpoint, PushTransport::WebPush, true);
    let note = notification(NotificationCategory::Requests);
    deliver(&state, &sender(&state), &user, &note);
    deliver(&state, &sender(&state), &user, &note);

    let ok = FakeService::answering(201);
    state
        .db
        .get()
        .unwrap()
        .execute(
            "UPDATE push_subscriptions SET endpoint = ?1 WHERE id = 'sub-1'",
            [&ok.endpoint],
        )
        .unwrap();
    assert_eq!(deliver(&state, &sender(&state), &user, &note), 1);

    let failures: i64 = state
        .db
        .get()
        .unwrap()
        .query_row(
            "SELECT failures FROM push_subscriptions WHERE id = 'sub-1'",
            [],
            |r| r.get(0),
        )
        .unwrap();
    assert_eq!(failures, 0, "a delivery must reset the streak");
}

#[test]
fn a_transport_we_cannot_speak_yet_is_left_alone() {
    // APNs/FCM rows are stored but not deliverable without credentials.
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::Apns, true);
    assert_eq!(
        deliver(
            &state,
            &sender(&state),
            &user,
            &notification(NotificationCategory::Requests)
        ),
        0
    );
    assert_eq!(service.hits(), 0, "nothing should have been sent");
    assert_eq!(
        subscription_count(&state, &user),
        1,
        "the device stays registered"
    );
}

#[test]
fn a_web_push_row_without_its_keys_fails_that_endpoint_only() {
    // Without p256dh/auth there is nothing to encrypt to.
    let service = FakeService::answering(201);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, false);
    assert_eq!(
        deliver(
            &state,
            &sender(&state),
            &user,
            &notification(NotificationCategory::Requests)
        ),
        0
    );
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
    assert_eq!(
        deliver(
            &state,
            &sender(&state),
            &user,
            &notification(NotificationCategory::Media)
        ),
        0
    );
    assert!(!is_subscribed(&state, &user));
}

#[test]
fn endpoints_without_a_usable_key_are_skipped_rather_than_re_keyed() {
    // A fresh keypair would not match what those browsers subscribed with.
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
        assert_eq!(
            deliver(
                &state,
                &sender(&state),
                &user,
                &notification(NotificationCategory::Requests)
            ),
            0
        );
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
    drop(std::net::TcpStream::connect(addr).expect("connect"));

    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    assert_eq!(
        deliver(
            &state,
            &sender(&state),
            &user,
            &notification(NotificationCategory::Requests)
        ),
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

    deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );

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

    deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );

    let written = records(&state, &user);
    assert_eq!(written.len(), 1);
    assert_eq!(written[0].status, DeliveryStatus::Gone);
    assert_eq!(subscription_count(&state, &user), 0);
}

#[test]
fn a_refusal_is_written_down_in_the_services_own_words() {
    let service = FakeService::answering(400);
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );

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

    deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );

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

    deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );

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

    let sent = deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );

    assert_eq!(sent, 0);
    assert_eq!(service.hits(), 0);
    let said = records(&state, &user)[0].error.clone().unwrap_or_default();
    assert!(said.contains("not a public internet address"), "{said}");
}

#[test]
fn a_push_service_answer_longer_than_any_service_sends_is_refused_unread() {
    let service = FakeService::answering_with(400, "x".repeat(1 << 20));
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);

    deliver(
        &state,
        &sender(&state),
        &user,
        &notification(NotificationCategory::Requests),
    );

    let written = records(&state, &user);
    let said = written[0].error.as_deref().unwrap_or_default();
    assert_eq!(written[0].status, DeliveryStatus::Failed);
    assert!(said.starts_with("curl exit 63"), "{said}");
}

#[test]
fn a_web_push_endpoint_that_never_answers_is_dropped_after_repeated_failures() {
    let service = FakeService::hanging_up();
    let (state, user) = state_with_endpoint(&service.endpoint, PushTransport::WebPush, true);
    let note = notification(NotificationCategory::Requests);

    for _ in 0..push_subs::MAX_FAILURES {
        deliver(&state, &sender(&state), &user, &note);
    }

    assert_eq!(subscription_count(&state, &user), 0);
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
    let listener = TcpListener::bind("127.0.0.1:0").expect("bind");
    let endpoint = format!("http://{}/push/abc", listener.local_addr().unwrap());
    thread::spawn(move || {
        let (mut stream, _) = listener.accept().expect("accept");
        drain_request(&stream);
        told.recv().expect("told to answer");
        let answer = "HTTP/1.1 201 X\r\nContent-Length: 0\r\nConnection: close\r\n\r\n";
        let _ = stream.write_all(answer.as_bytes());
    });
    endpoint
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
