//! What lets somebody reach this server through a KROMA+ relay: the connections
//! that wait there for a visitor, the certificate a visitor is shown, and the
//! same pages and API as on every other port. See `docs/relay.md`.

mod certificate;
mod dial;
mod lines;
mod names;
mod visitors;

use std::sync::Arc;

use axum::Router;
use kroma_engine::state::SharedState;
use kroma_tls::{HostName, Shown};
use kroma_tunnel::Standing;
use tokio::sync::watch;
use tokio::task::JoinSet;

/// The name this server is reached by, and where it stands with the relay that
/// serves it best.
#[derive(Debug, Clone, Default, PartialEq, Eq)]
struct Reached {
    host: Option<HostName>,
    standing: Standing,
}

/// Follows the `remoteRelay` setting for as long as what it returns is held.
pub fn keep(state: &SharedState, app: Router) -> JoinSet<()> {
    let shown = Arc::new(Shown::nothing_yet());
    let (tell, reached) = watch::channel(Reached::default());
    let mut kept = JoinSet::new();
    kept.spawn(lines::follow(state.clone(), (app, shown.clone()), tell));
    kept.spawn(certificate::keep(state.clone(), shown, reached));
    kept
}

#[cfg(test)]
mod tests;
