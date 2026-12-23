use std::time::{Duration, Instant};

use kroma_db::push_subs::{self, PushSubscription};
use kroma_module_host::HostStorage;

use kroma_domain::{
    DeliveryStatus, Interruption, Notification, NotificationCategory, NotificationEvent,
    PushTransport, User,
};

use crate::db::Pool;
use crate::infra::reach::public_reach;
use crate::services::jobs::now_ms;
use crate::services::notify::art;
use crate::services::notify::record;

use super::credentials::sender;
use super::outbox::Outbox;
use super::transports;
use super::{payload_of, urgency_of, Sender};

#[cfg(test)]
mod tests;

const MAX_ANSWER_BYTES: u64 = 64 * 1024;
const DELIVERY_BUDGET: Duration = Duration::from_secs(30);
const PAST_DEADLINE: &str = "the delivery to this account ran past its 30 seconds";

/// Sends to every endpoint `user_id` has registered and returns how many
/// accepted it. Any failure here costs a push, never the in-app notification.
/// An endpoint still waiting after 30 seconds is not contacted this time.
pub fn deliver<S: HostStorage>(
    state: &S,
    sender: &Sender,
    user_id: &str,
    notification: &Notification,
) -> usize {
    deliver_until(
        &Outbox::of(state),
        sender,
        &Delivery::new(user_id, notification),
    )
}

pub(super) struct Delivery<'a> {
    user_id: &'a str,
    notification: &'a Notification,
    deadline: Instant,
}

impl<'a> Delivery<'a> {
    pub(super) fn new(user_id: &'a str, notification: &'a Notification) -> Self {
        Self {
            user_id,
            notification,
            deadline: Instant::now() + DELIVERY_BUDGET,
        }
    }
}

pub(super) fn deliver_until(outbox: &Outbox, sender: &Sender, delivery: &Delivery<'_>) -> usize {
    let notification = delivery.notification;
    let subs = subscriptions_of(&outbox.db, delivery.user_id);
    if subs.is_empty() {
        return 0;
    }
    let payload = payload_of(notification);
    let out = outgoing(outbox, notification, &payload);

    let mut sent = 0;
    for sub in subs {
        let attempt = if Instant::now() < delivery.deadline {
            send_one(&outbox.db, sender, &sub, &out)
        } else {
            Attempt::failed(PAST_DEADLINE)
        };
        if attempt.status == DeliveryStatus::Sent {
            sent += 1;
        }
        if let Some(error) = &attempt.error {
            tracing::warn!(error = %error, endpoint = %sub.endpoint, "push failed");
        }
        let Attempt { status, error } = attempt;
        record::attempt(&outbox.db, &notification.id, &sub, status, error);
    }
    sent
}

fn outgoing<'a>(
    outbox: &Outbox,
    notification: &'a Notification,
    payload: &'a [u8],
) -> transports::Outgoing<'a> {
    transports::Outgoing {
        notification,
        web_payload: payload,
        urgency: urgency_of(notification),
        actions: transports::native_actions(notification),
        native_image: art::native_image_url(notification, outbox.public_url.as_deref()),
        category: transports::push_category(notification),
    }
}

fn subscriptions_of(db: &Pool, user_id: &str) -> Vec<PushSubscription> {
    let Ok(conn) = db.get() else {
        return Vec::new();
    };
    push_subs::subscriptions_for_user(&conn, user_id).unwrap_or_default()
}

/// Sends one "push is working" message to a user's own devices, deliberately
/// bypassing the category preferences: the user just pressed the button.
pub fn send_test<S: HostStorage>(state: &S, user: &User) -> anyhow::Result<usize> {
    let sender = sender(state);
    let locale = crate::i18n::user_locale(user);
    let notification = Notification {
        id: "test".into(),
        category: NotificationCategory::System,
        event: NotificationEvent::SystemTest,
        title: crate::i18n::t(locale, "notifications.test.title", &[]),
        body: crate::i18n::t(locale, "notifications.test.body", &[]),
        subject: None,
        actor: None,
        data: None,
        group_key: None,
        link: Some("/".into()),
        image_url: None,
        actions: Vec::new(),
        push_category: None,
        interruption: Interruption::Active,
        read: false,
        resolved: false,
        resolved_by: None,
        expires_at: None,
        count: 1,
        created_at: now_ms(),
        updated_at: now_ms(),
    };
    Ok(deliver(state, &sender, &user.id, &notification))
}

pub(super) struct Attempt {
    pub status: DeliveryStatus,
    pub error: Option<String>,
}

impl Attempt {
    fn sent() -> Self {
        Self {
            status: DeliveryStatus::Sent,
            error: None,
        }
    }

    fn gone() -> Self {
        Self {
            status: DeliveryStatus::Gone,
            error: None,
        }
    }

    fn failed(error: impl Into<String>) -> Self {
        Self {
            status: DeliveryStatus::Failed,
            error: Some(error.into()),
        }
    }
}

fn send_one(
    db: &Pool,
    sender: &Sender,
    sub: &PushSubscription,
    out: &transports::Outgoing<'_>,
) -> Attempt {
    let request = match transports::build(sender, sub, out, now_ms() / 1_000) {
        Ok(Some(request)) => request,
        Ok(None) => return Attempt::failed("no credentials for this transport on this server"),
        Err(e) => return Attempt::failed(format!("{e:#}")),
    };
    match answer_to(sub, request) {
        Ok(response) => settled(db, sub, &response),
        Err(e) => unanswered(db, sub, &e),
    }
}

fn answer_to(
    sub: &PushSubscription,
    mut request: kroma_push::PushRequest,
) -> anyhow::Result<kroma_http::Response> {
    let response = send_to(sub, &request)?;
    if !transports::retry(sub, &mut request, response.status, &response.text()) {
        return Ok(response);
    }
    tracing::debug!(endpoint = %sub.endpoint, "retrying push after an adjustable rejection");
    send_to(sub, &request)
}

fn settled(db: &Pool, sub: &PushSubscription, response: &kroma_http::Response) -> Attempt {
    let (status, body) = (response.status, response.text());
    if (200..300).contains(&status) {
        let _ = push_subs::record_success(db, &sub.id, now_ms());
        return Attempt::sent();
    }
    if transports::is_gone(sub, status, &body) {
        tracing::info!(endpoint = %sub.endpoint, status, "dropping dead push endpoint");
        let _ = push_subs::drop_subscription(db, &sub.id);
        return Attempt::gone();
    }
    if is_transient(status) {
        // Not this endpoint's fault, so it earns no strike.
        return Attempt::failed(format!("push service is unavailable ({status}): {body}"));
    }
    strike(db, sub);
    Attempt::failed(format!("push service returned {status} {body}"))
}

fn unanswered(db: &Pool, sub: &PushSubscription, error: &anyhow::Error) -> Attempt {
    if sub.transport == PushTransport::WebPush {
        strike(db, sub);
    }
    Attempt::failed(format!("{error:#}"))
}

fn strike(db: &Pool, sub: &PushSubscription) {
    if push_subs::record_failure(db, &sub.id).unwrap_or(false) {
        tracing::info!(endpoint = %sub.endpoint, "dropping push endpoint after repeated failures");
        let _ = push_subs::drop_subscription(db, &sub.id);
    }
}

// Whether a rejection is the SERVICE's problem rather than this endpoint's. A
// 429 or 5xx hits every device at once, so counting it towards
// `push_subs::MAX_FAILURES` unsubscribes a whole household on one outage.
fn is_transient(status: u16) -> bool {
    // 408: no transport sends it today, but a proxy in front of one can.
    status == 408 || status == 429 || (500..600).contains(&status)
}

fn send_to(
    sub: &PushSubscription,
    request: &kroma_push::PushRequest,
) -> anyhow::Result<kroma_http::Response> {
    let fetch = match sub.transport {
        PushTransport::WebPush => public_reach(kroma_http::Fetch::new().purpose("push")),
        _ => kroma_http::Fetch::new().purpose("push"),
    };
    post(fetch, request)
}

pub(super) fn send(request: &kroma_push::PushRequest) -> anyhow::Result<kroma_http::Response> {
    post(kroma_http::Fetch::new().purpose("push"), request)
}

// `http2` is not a preference: APNs refuses HTTP/1.1 outright.
fn post(
    fetch: kroma_http::Fetch,
    request: &kroma_push::PushRequest,
) -> anyhow::Result<kroma_http::Response> {
    let mut fetch = fetch.max_time(15).max_bytes(MAX_ANSWER_BYTES);
    if request.http2 {
        fetch = fetch.http2();
    }
    let mut content_type = "application/octet-stream";
    for (name, value) in &request.headers {
        if name.eq_ignore_ascii_case("content-type") {
            content_type = match value.as_str() {
                "application/json" => "application/json",
                "application/x-www-form-urlencoded" => "application/x-www-form-urlencoded",
                _ => "application/octet-stream",
            };
            continue; // `post_bytes` sets it; sending it twice confuses curl
        }
        fetch = fetch.header(name, value.clone());
    }
    fetch.post_bytes(&request.url, content_type, &request.body)
}
