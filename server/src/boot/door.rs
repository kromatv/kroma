//! The HTTPS listener behind the port a router forwards, on a server whose own
//! HTTPS is off: there for as long as the admin wants the way in from the
//! internet, with no restart. See `docs/direct-connection.md`.

use std::net::SocketAddr;
use std::time::Duration;

use axum::Router;
use axum_server::Handle;
use kroma_engine::services::direct::{PublicRoute, FROM_OUTSIDE_KEY};
use kroma_engine::state::SharedState;
use tokio::task::JoinSet;
use tokio::time::sleep;
use tracing::warn;

use super::https::{port_for_https, prepared, spawn_https_listener, Https};
use super::public_certificate;

const LOOK_EVERY: Duration = Duration::from_secs(1);
const TRY_AGAIN: Duration = Duration::from_secs(30);
const TIME_TO_FINISH: Duration = Duration::from_secs(3);

/// Follows the setting for as long as what it returns is held.
pub fn keep(state: &SharedState, app: Router) -> JoinSet<()> {
    let mut kept = JoinSet::new();
    kept.spawn(follow(state.clone(), app));
    kept
}

async fn follow(state: SharedState, app: Router) {
    let mut door = None;
    loop {
        let port = wanted(&state);
        door = followed(door, port, (&state, &app)).await;
        state.direct.set_door(door.is_some());
        if door.is_none() {
            state.direct.set_public_route(PublicRoute::Closed);
        }
        let is_refused = port.is_some() && door.is_none();
        sleep(if is_refused { TRY_AGAIN } else { LOOK_EVERY }).await;
    }
}

fn wanted(state: &SharedState) -> Option<u16> {
    let is_forbidden = state.config.https_override == Some(false);
    let is_wanted = !is_forbidden && state.settings.get_bool(FROM_OUTSIDE_KEY, false);
    is_wanted.then(|| port_for_https(state))
}

async fn followed(
    door: Option<Door>,
    port: Option<u16>,
    (state, app): (&SharedState, &Router),
) -> Option<Door> {
    let port = port?;
    match door.filter(|door| door.port == port) {
        Some(door) => Some(door),
        None => Door::open(state, app, port).await,
    }
}

/// Dropped, it lets the requests under way finish and takes no other.
struct Door {
    port: u16,
    handle: Handle<SocketAddr>,
    _certificate: JoinSet<()>,
}

impl Door {
    async fn open(state: &SharedState, app: &Router, port: u16) -> Option<Self> {
        let https = prepared(state, port)
            .and_then(Https::signed_for_all)
            .inspect_err(|why| warn!("no way in from the internet: {why:#}"))
            .ok()?;
        let handle = Handle::new();
        spawn_https_listener(&https, app, handle.clone());
        handle.listening().await?;
        let mut certificate = JoinSet::new();
        certificate.spawn(public_certificate::keep(state.clone(), https.shown));
        Some(Self {
            port,
            handle,
            _certificate: certificate,
        })
    }
}

impl Drop for Door {
    fn drop(&mut self) {
        self.handle.graceful_shutdown(Some(TIME_TO_FINISH));
    }
}

#[cfg(test)]
mod tests;
