use std::future::Future;
use std::sync::Arc;

use serde::de::DeserializeOwned;
use serde_json::Value;

use crate::{BoxFuture, Ctx, Error, Result};

type Handler = Arc<dyn Fn(Ctx, Value) -> BoxFuture<Result> + Send + Sync>;

/// The bus topics a module is woken by, each with its handler. A topic is
/// matched against an event's `type`, one topic at a time: the bus carries
/// high-rate traffic a module has no use for. Delivery is best-effort and
/// unordered, so what must not be missed belongs in a job that reconciles.
#[derive(Clone, Default)]
pub struct Events(Vec<(&'static str, Handler)>);

impl Events {
    pub fn new() -> Self {
        Self::default()
    }

    /// Calls `handler` with every event whose `type` is `topic`, read into its
    /// `T`. The event is whole, `type` included, so a `serde_json::Value` takes
    /// any; one that does not read as `T` is logged and dropped.
    pub fn on<T, F, Fut>(mut self, topic: &'static str, handler: F) -> Self
    where
        T: DeserializeOwned + Send + 'static,
        F: Fn(Ctx, T) -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result> + Send + 'static,
    {
        let handler: Handler =
            Arc::new(
                move |ctx, payload| match serde_json::from_value::<T>(payload) {
                    Ok(event) => Box::pin(handler(ctx, event)),
                    Err(unread) => Box::pin(async move { Err(unread.into()) }),
                },
            );
        self.0.push((topic, handler));
        self
    }

    /// The topics this module is woken by, each once, in the order they were
    /// added.
    pub fn topics(&self) -> Vec<&'static str> {
        let mut topics: Vec<&'static str> = Vec::new();
        for (topic, _) in &self.0 {
            if !topics.contains(topic) {
                topics.push(topic);
            }
        }
        topics
    }

    pub(crate) async fn deliver(&self, ctx: Ctx, topic: &str, payload: Value) {
        for failed in self.failures(ctx, topic, payload).await {
            tracing::warn!(%topic, error = %failed, "an event handler failed");
        }
    }

    pub(crate) async fn failures(&self, ctx: Ctx, topic: &str, payload: Value) -> Vec<Error> {
        let mut failures = Vec::new();
        for (_, handler) in self.0.iter().filter(|(wanted, _)| *wanted == topic) {
            failures.extend(handler(ctx.clone(), payload.clone()).await.err());
        }
        failures
    }
}
