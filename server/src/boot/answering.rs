//! The requests a way into the server is still answering, so that a stop lets
//! them end and goes no later than it has to.

use std::sync::Arc;
use std::time::Duration;

use axum::Router;
use axum::extract::{Request, State};
use axum::middleware::{Next, from_fn_with_state};
use axum::response::Response;
use tokio::sync::RwLock;

#[derive(Clone, Default)]
pub struct Answering(Arc<RwLock<()>>);

impl Answering {
    /// `app`, with each of its requests known here until its answer begins.
    pub fn followed(&self, app: Router) -> Router {
        app.layer(from_fn_with_state(self.clone(), answered))
    }

    /// Returns once the answer to every request asked so far has begun, or
    /// after `at_most`.
    pub async fn over(&self, at_most: Duration) {
        let _ = tokio::time::timeout(at_most, self.0.write()).await;
    }
}

async fn answered(State(answering): State<Answering>, asked: Request, next: Next) -> Response {
    let _held = answering.0.read().await;
    next.run(asked).await
}

#[cfg(test)]
mod tests;
