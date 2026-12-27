use std::sync::Arc;

use kroma_engine::infra::events::Envelope;
use kroma_module_supervisor::Supervisor;
use tokio::sync::broadcast::Receiver;
use tokio::sync::broadcast::error::RecvError;

use super::Subscriptions;
use crate::state::SharedState;

const ANSWER_WITHIN_SECS: u32 = 10;

/// Read the bus forever and deliver each event to the modules that asked for its
/// topic. Spawned once at boot.
///
/// Delivery is best effort: a module that does not run, and a bus this task was
/// too slow to read, both miss events, and the module reconciles on its next job.
/// Only broadcasts go out, because an addressed event is one user's business.
pub fn deliver(state: SharedState, supervisor: Arc<Supervisor>, subs: Arc<Subscriptions>) {
    tokio::spawn(until_closed(state.events.subscribe(), supervisor, subs));
}

async fn until_closed(
    mut bus: Receiver<Envelope>,
    supervisor: Arc<Supervisor>,
    subs: Arc<Subscriptions>,
) {
    while let Some(envelope) = next(&mut bus).await {
        send(&supervisor, &subs, &envelope);
    }
}

async fn next(bus: &mut Receiver<Envelope>) -> Option<Envelope> {
    loop {
        match bus.recv().await {
            Ok(envelope) => return Some(envelope),
            Err(RecvError::Lagged(dropped)) => {
                tracing::warn!(dropped, "module event delivery fell behind");
            }
            Err(RecvError::Closed) => return None,
        }
    }
}

fn send(supervisor: &Supervisor, subs: &Subscriptions, envelope: &Envelope) {
    if !subs.any() {
        return;
    }
    let Some(payload) = envelope.payload_for_modules() else {
        return;
    };
    for (module_id, topic) in deliveries(payload, subs) {
        post_event(supervisor, (&module_id, &topic), payload);
    }
}

fn deliveries(payload: &str, subs: &Subscriptions) -> Vec<(String, String)> {
    let Some(topic) = topic_of(payload) else {
        return Vec::new();
    };
    subs.wanting(&topic)
        .into_iter()
        .map(|id| (id, topic.clone()))
        .collect()
}

fn topic_of(payload: &str) -> Option<String> {
    let value: serde_json::Value = serde_json::from_str(payload).ok()?;
    value.get("type")?.as_str().map(str::to_string)
}

fn post_event(supervisor: &Supervisor, (module_id, topic): (&str, &str), payload: &str) {
    let Some(endpoint) = supervisor.endpoint_of(module_id) else {
        return;
    };
    let url = endpoint.url(&format!("/_event/{topic}"));
    let token = supervisor.port_token(module_id);
    let body = payload.to_string();
    tokio::task::spawn_blocking(move || {
        let sent = kroma_http::Loopback::new()
            .header("authorization", format!("Bearer {token}"))
            .max_time(ANSWER_WITHIN_SECS)
            .post_bytes(&url, "application/json", body.as_bytes());
        if let Err(e) = sent {
            tracing::debug!(url = %url, "event delivery failed: {e:#}");
        }
    });
}

#[cfg(test)]
mod tests;
