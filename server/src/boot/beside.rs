//! The ways into this server beside its plain HTTP port: its own HTTPS, the port
//! a router forwards, and the relays. They close together, and leave the
//! requests they brought the time to be answered.

use std::net::SocketAddr;
use std::time::Duration;

use axum::Router;
use axum_server::Handle;
use kroma_engine::state::SharedState;
use tokio::task::JoinSet;

use super::answering::Answering;
use super::https::{spawn_https_listener, Https};
use super::{door, public_certificate, relay};

const TIME_TO_FINISH: Duration = Duration::from_secs(3);

pub struct WaysBeside {
    https: Handle<SocketAddr>,
    followed: [JoinSet<()>; 2],
    answering: Answering,
}

impl WaysBeside {
    pub fn open(state: &SharedState, app: Router, https: Option<Https>) -> Self {
        let answering = Answering::default();
        let app = answering.followed(app);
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
        self.answering.over(TIME_TO_FINISH).await;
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

#[cfg(test)]
mod tests;
