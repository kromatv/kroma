//! Serving: the HTTP listener, the optional HTTPS one, the socket modules call
//! back on, and the modules themselves, from the moment the port opens to the
//! one the process is asked to stop. Requests are answered before the modules
//! are up, and until the jobs and the modules have stopped.

use std::future::Future;
use std::net::SocketAddr;
use std::sync::Arc;

use anyhow::Context;
use axum::Router;
use kroma_engine::services::{listings, people, sections};
use kroma_engine::state::SharedState;
use kroma_module_host::NetworkPolicyOf;
use kroma_module_supervisor::Supervisor;
use tokio::net::TcpListener;
use tracing::info;

use super::beside::WaysBeside;
use super::folders::folder_roots;
use super::https::{
    build_https, cert_download_route, https_redirect_router, redirects, Https, CERT_ROUTE,
};
use super::seam::{SeamSocket, Served};
use super::shutdown;
use super::sockets::{own_ports_of, NetworkSockets};
use super::sound::sound_engine_of;
use super::warm::FirstPass;
use super::wiring::enabled_in;
use crate::api;
use crate::api::host_events::{deliver, Subscriptions};

/// Opens the port at `addr`. Whoever calls from here on waits for the answer
/// [`Serving::run`] gives, instead of being refused while the server starts.
pub async fn listen(addr: SocketAddr) -> anyhow::Result<TcpListener> {
    TcpListener::bind(addr)
        .await
        .with_context(|| format!("failed to bind {addr}"))
}

/// A server that has all it answers with, and does not answer yet.
pub struct Serving {
    state: SharedState,
    supervisor: Arc<Supervisor>,
    subscriptions: Arc<Subscriptions>,
    app: Router,
    https: Option<Https>,
    read: FirstPass,
}

impl Serving {
    /// Reads the certificates, the last thing on the disk an answer waits for:
    /// whatever else reads it starts after this. The modules start once `read`
    /// is over.
    // The delivery of events to the modules starts here rather than while
    // building the router: constructing a router must not spawn anything, and
    // this outlives it.
    pub fn ready(state: SharedState, supervisor: Arc<Supervisor>, read: FirstPass) -> Self {
        let subscriptions = Arc::new(Subscriptions::default());
        deliver(state.clone(), supervisor.clone(), subscriptions.clone());
        let mut app = api::router(state.clone(), supervisor.clone());
        let https = build_https(&state);
        if let Some(https) = &https {
            app = app.route(CERT_ROUTE, cert_download_route(https.cert_pem.clone()));
        }
        Self {
            state,
            supervisor,
            subscriptions,
            app,
            https,
            read,
        }
    }

    /// Serve on `listener` until a shutdown signal, then stop the jobs and every
    /// module. Nothing outlives this call.
    pub async fn run(self, listener: TcpListener) -> anyhow::Result<()> {
        self.until(listener, shutdown::signalled()).await
    }

    fn redirecting(&self) -> Option<Router> {
        let https = self.https.as_ref().filter(|_| redirects(&self.state))?;
        Some(https_redirect_router(https))
    }

    async fn until(
        self,
        listener: TcpListener,
        stop: impl Future<Output = ()> + Send + 'static,
    ) -> anyhow::Result<()> {
        let redirecting = self.redirecting();
        let role = redirecting.as_ref().map_or("API under /api", |_| "redirecting to https");
        info!("KROMA listening on http://{}  ({role})", listener.local_addr()?);
        rule_module_traffic(&self.state, &self.supervisor);
        let seam = open_seam(&self.state, &self.supervisor, self.subscriptions);
        let beside = WaysBeside::open(&self.state, self.app.clone(), self.https);
        tokio::spawn(start_after(
            self.read,
            self.state.clone(),
            self.supervisor.clone(),
        ));
        let (state, supervisor) = (self.state.clone(), self.supervisor);
        let work_ended = async move {
            stop.await;
            shutdown::stop_work(&state, supervisor).await;
        };

        shutdown::serve_until(listener, redirecting.unwrap_or(self.app), work_ended).await?;

        beside.close().await;
        self.state.hls.close().await;
        drop(seam);
        shutdown::write_what_is_pending(&self.state).await;
        Ok(())
    }
}

fn rule_module_traffic(state: &SharedState, supervisor: &Supervisor) {
    supervisor.serve_gateways(
        NetworkPolicyOf(state.network.clone()),
        tokio::runtime::Handle::current(),
        folder_roots(state),
    );
    supervisor.rule_sockets_with(Arc::new(NetworkSockets(state.network.clone())));
    supervisor.guard_own_ports(own_ports_of(state.network.clone()));
    supervisor.decode_sound_with(sound_engine_of(state.clone()));
    supervisor.start_installs_when(enabled_in(&state.settings));
}

fn open_seam(
    state: &SharedState,
    supervisor: &Arc<Supervisor>,
    subscriptions: Arc<Subscriptions>,
) -> (SeamSocket, Option<Served>) {
    let socket = SeamSocket::bind(supervisor);
    let router = api::seam::router(state.clone(), supervisor.clone(), subscriptions);
    let served = socket.serve(router);
    (socket, served)
}

async fn start_after(read: FirstPass, state: SharedState, supervisor: Arc<Supervisor>) {
    learn_public_address(state.clone());
    read.over().await;
    keep_lists_ahead(&state);
    start_modules(&state, &supervisor);
}

// A plain thread: the runtime waits for its own blocking tasks when it ends, and
// one that compiles a module would keep a server from stopping.
fn start_modules(state: &SharedState, supervisor: &Arc<Supervisor>) {
    let enabled = enabled_in(&state.settings);
    let runtime = tokio::runtime::Handle::current();
    let (state, supervisor) = (state.clone(), supervisor.clone());
    std::thread::spawn(move || {
        supervisor.spawn_enabled(&*enabled);
        if !supervisor.is_closing() {
            let _entered = runtime.enter();
            once_modules_are_up(&state, &supervisor);
        }
    });
}

fn once_modules_are_up(state: &SharedState, supervisor: &Arc<Supervisor>) {
    supervisor.spawn_watchdog();
    supervisor.spawn_hot_reload();
    spawn_module_auto_update(state, supervisor);
    sections::warm_up_again(state.clone());
    sections::keep_homes_ahead(state.clone());
}

fn learn_public_address(state: SharedState) {
    tokio::spawn(async move { state.direct.learn_public_address(&state.settings).await });
}

fn keep_lists_ahead(state: &SharedState) {
    let listed = listings::warm_listings(state.clone());
    people::warm_credits_after(state.clone(), listed);
    listings::keep_listings_ahead(state.clone());
    people::keep_credits_ahead(state.clone());
}

fn spawn_module_auto_update(state: &SharedState, supervisor: &Arc<Supervisor>) {
    if !state.settings.get_bool("moduleAutoUpdate") {
        return;
    }
    let (state, supervisor) = (state.clone(), supervisor.clone());
    tokio::spawn(async move { kroma_module_store::update::auto_update(&state, &supervisor).await });
}

#[cfg(test)]
mod tests;
