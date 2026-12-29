//! The ways into this server beside its plain HTTP port: its own HTTPS, the port
//! a router forwards, and the relays. They close together, and leave the
//! requests they brought the time to be answered.

use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use axum::extract::{Request, State};
use axum::middleware::{from_fn_with_state, Next};
use axum::response::Response;
use axum::Router;
use axum_server::Handle;
use kroma_engine::state::SharedState;
use tokio::sync::RwLock;
use tokio::task::JoinSet;

use super::https::{spawn_https_listener, Https};
use super::{door, public_certificate, relay};

const TIME_TO_FINISH: Duration = Duration::from_secs(3);

pub struct WaysBeside {
    https: Handle<SocketAddr>,
    followed: [JoinSet<()>; 2],
    answering: Arc<RwLock<()>>,
}

impl WaysBeside {
    pub fn open(state: &SharedState, app: Router, https: Option<Https>) -> Self {
        let answering = Arc::new(RwLock::new(()));
        let app = app.layer(from_fn_with_state(answering.clone(), answered));
        let handle = Handle::new();
        let relays = relay::keep(state, app.clone());
        let own = match https {
            Some(https) => own_https(state, &app, (https, handle.clone())),
            None => door::keep(state, app),
        };
        Self {
            https: handle,
            followed: [relays, own],
            answering,
        }
    }

    /// Lets nobody else in, and returns once whoever is inside is answered, or
    /// after three seconds.
    pub async fn close(self) {
        self.https.graceful_shutdown(Some(TIME_TO_FINISH));
        drop(self.followed);
        let _ = tokio::time::timeout(TIME_TO_FINISH, self.answering.write()).await;
    }
}

fn own_https(
    state: &SharedState,
    app: &Router,
    (https, handle): (Https, Handle<SocketAddr>),
) -> JoinSet<()> {
    spawn_https_listener(&https, app, handle);
    let mut certificate = JoinSet::new();
    certificate.spawn(public_certificate::keep(state.clone(), https.shown));
    certificate
}

async fn answered(State(answering): State<Arc<RwLock<()>>>, asked: Request, next: Next) -> Response {
    let _held = answering.read().await;
    next.run(asked).await
}

#[cfg(test)]
mod tests;
