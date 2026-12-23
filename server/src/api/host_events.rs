//! The `/_host/register-events` callback a module POSTs to say which event
//! topics it wants. [`deliver`] is the task that sends them.
//!
//! Modules could already publish onto the bus and never hear it, so a module
//! could be CALLED by another one and never react to one. This is the other half:
//! the core reads the bus, matches each event's `type` against what modules asked
//! for, and POSTs it to each subscriber's `/_event/{topic}`.
//!
//! Push rather than a stream a module holds open, for the same reason jobs are
//! push: the supervisor already knows every module's port, a restarted module
//! needs no reconnection, and there is no connection to leak. The cost is that
//! delivery is best-effort — a module that was down missed what fired — so
//! anything that must not be missed belongs in a job that reconciles state.
//!
//! The core learns nothing about what a topic MEANS. It matches a string it was
//! handed against a string a module asked for.

use std::collections::{HashMap, HashSet};
use std::sync::{Arc, RwLock};

use axum::http::StatusCode;
use axum::response::{IntoResponse, Response};
use axum::routing::post;
use axum::{Extension, Json, Router};
use kroma_module_supervisor::Supervisor;

use crate::state::SharedState;

mod delivery;

pub use delivery::deliver;

/// Who wants which topic. Rebuilt per registration rather than accumulated, so a
/// module that respawns with a different set replaces its old one.
#[derive(Default)]
pub struct Subscriptions {
    by_module: RwLock<HashMap<String, HashSet<String>>>,
}

impl Subscriptions {
    /// Replace `module_id`'s topics with `topics`. An empty set unsubscribes it.
    pub fn set(&self, module_id: &str, topics: HashSet<String>) {
        let mut all = self.by_module.write().unwrap();
        if topics.is_empty() {
            all.remove(module_id);
        } else {
            all.insert(module_id.to_string(), topics);
        }
    }

    /// The modules that asked for `topic`.
    pub fn wanting(&self, topic: &str) -> Vec<String> {
        self.by_module
            .read()
            .unwrap()
            .iter()
            .filter(|(_, topics)| topics.contains(topic))
            .map(|(id, _)| id.clone())
            .collect()
    }

    fn any(&self) -> bool {
        !self.by_module.read().unwrap().is_empty()
    }
}

/// The `/_host/register-events` route; a module subscribes itself only.
pub fn routes(supervisor: Arc<Supervisor>, subs: Arc<Subscriptions>) -> Router<SharedState> {
    Router::new()
        .route("/_host/register-events", post(register))
        .layer(Extension(subs))
        .layer(Extension(supervisor))
}

#[derive(serde::Deserialize)]
#[serde(rename_all = "camelCase")]
struct RegisterBody {
    module_id: String,
    topics: Vec<String>,
}

async fn register(
    Extension(subs): Extension<Arc<Subscriptions>>,
    Extension(supervisor): Extension<Arc<Supervisor>>,
    headers: axum::http::HeaderMap,
    Json(body): Json<RegisterBody>,
) -> Response {
    if !supervisor.request_speaks_for(&body.module_id, &headers) {
        return (StatusCode::UNAUTHORIZED, "bad host token").into_response();
    }
    let count = body.topics.len();
    subs.set(&body.module_id, body.topics.into_iter().collect());
    tracing::info!(module = %body.module_id, topics = count, "module subscribed to events");
    StatusCode::NO_CONTENT.into_response()
}

#[cfg(test)]
mod tests;
