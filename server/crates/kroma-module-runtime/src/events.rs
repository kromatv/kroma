use std::sync::Arc;

use axum::http::StatusCode;
use kroma_module_host::host_token::{require_host_token, HostToken};
use kroma_module_host::ServerModule;

use crate::remote_host::RemoteHost;
use crate::serve::Modules;

// Deduplicated: two modules in one process may both want a topic, and the core
// should be told about it once.
pub(crate) fn wanted_topics(modules: &[Box<dyn ServerModule<RemoteHost>>]) -> Vec<String> {
    let mut seen: Vec<String> = Vec::new();
    for topic in modules.iter().flat_map(|module| module.events()) {
        if !seen.iter().any(|t| t == topic) {
            seen.push(topic.to_string());
        }
    }
    seen
}

pub(crate) fn event_router(modules: Arc<Modules>, token: String) -> axum::Router<RemoteHost> {
    axum::Router::new()
        .route("/_event/{topic}", axum::routing::post(deliver_event))
        .route_layer(axum::middleware::from_fn_with_state(
            HostToken(token),
            require_host_token,
        ))
        .layer(axum::Extension(modules))
}

// Answers before the handlers run: the core is fanning out to every subscriber
// and must not be held up by one module's work, and it has nothing to do with a
// failure anyway. A handler that needs to report something publishes or notifies.
async fn deliver_event(
    axum::extract::State(host): axum::extract::State<RemoteHost>,
    axum::Extension(modules): axum::Extension<Arc<Modules>>,
    axum::extract::Path(topic): axum::extract::Path<String>,
    axum::Json(payload): axum::Json<serde_json::Value>,
) -> StatusCode {
    if !wanted_topics(&modules).contains(&topic) {
        tracing::debug!(%topic, "event delivered for a topic this process did not ask for");
        return StatusCode::NOT_FOUND;
    }
    tokio::spawn(async move {
        for module in modules
            .iter()
            .filter(|module| module.events().contains(&topic.as_str()))
        {
            module
                .on_event(host.clone(), topic.clone(), payload.clone())
                .await;
        }
    });
    StatusCode::ACCEPTED
}

pub(crate) fn register_events(url: &str, module_id: &str, host_token: &str, topics: &[String]) {
    let body = serde_json::json!({ "moduleId": module_id, "topics": topics });
    match kroma_http::Loopback::new()
        .header("authorization", format!("Bearer {host_token}"))
        .post_json(url, &body)
    {
        Ok(resp) if (200..300).contains(&resp.status) => {
            tracing::info!(?topics, "subscribed to core events");
        }
        Ok(resp) => tracing::warn!(
            status = resp.status,
            "core rejected the event subscription: {}",
            resp.text()
        ),
        Err(e) => tracing::warn!("could not subscribe to core events: {e:#}"),
    }
}
