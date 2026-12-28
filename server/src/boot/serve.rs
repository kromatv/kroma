//! Serving: the HTTP listener, the optional HTTPS one, the socket modules call
//! back on, and the modules themselves, from the moment the port opens to the
//! one the process is asked to stop. Requests are answered before the modules
//! are up.

use std::future::Future;
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use anyhow::Context;
use axum::Router;
use axum_server::Handle;
use kroma_engine::services::{listings, people, sections};
use kroma_engine::state::SharedState;
use kroma_module_host::NetworkPolicyOf;
use kroma_module_supervisor::Supervisor;
use tokio::net::TcpListener;
use tracing::info;

use super::door;
use super::folders::folder_roots;
use super::https::{
    build_https, cert_download_route, https_redirect_router, redirects, spawn_https_listener,
    Https, CERT_ROUTE,
};
use super::public_certificate;
use super::seam::{SeamSocket, Served};
use super::shutdown;
use super::sockets::{own_ports_of, NetworkSockets};
use super::wiring::enabled_in;
use crate::api;
use crate::api::host_events::{deliver, Subscriptions};

const HTTPS_DRAIN: Duration = Duration::from_secs(3);

/// Serve until a shutdown signal, then stop the jobs and every module.
/// Takes ownership of both: nothing outlives this call.
pub async fn run(
    state: SharedState,
    supervisor: Arc<Supervisor>,
    addr: SocketAddr,
) -> anyhow::Result<()> {
    let serving = Serving::ready(state, supervisor);
    let listener = listen(addr).await?;
    serving.until(listener, shutdown::signalled()).await
}

async fn listen(addr: SocketAddr) -> anyhow::Result<TcpListener> {
    TcpListener::bind(addr)
        .await
        .with_context(|| format!("failed to bind {addr}"))
}

struct Serving {
    state: SharedState,
    supervisor: Arc<Supervisor>,
    subscriptions: Arc<Subscriptions>,
    app: Router,
    https: Option<Https>,
}

impl Serving {
    // The delivery of events to the modules starts here rather than while
    // building the router: constructing a router must not spawn anything, and
    // this outlives it.
    fn ready(state: SharedState, supervisor: Arc<Supervisor>) -> Self {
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
        }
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
        start_modules(&self.state, &self.supervisor);
        let relayed = super::relay::keep(&self.state, self.app.clone());
        let door = self
            .https
            .is_none()
            .then(|| door::keep(&self.state, self.app.clone()));
        let https = serve_https(&self.state, &self.app, self.https);

        shutdown::serve_until(listener, redirecting.unwrap_or(self.app), stop).await?;

        https.graceful_shutdown(Some(HTTPS_DRAIN));
        drop((relayed, door));
        shutdown::stop_work(&self.state, self.supervisor).await;
        drop(seam);
        shutdown::write_what_is_pending(&self.state).await;
        Ok(())
    }
}

fn serve_https(state: &SharedState, app: &Router, https: Option<Https>) -> Handle<SocketAddr> {
    let handle = Handle::new();
    if let Some(https) = https {
        spawn_https_listener(&https, app, handle.clone());
        tokio::spawn(public_certificate::keep(state.clone(), https.shown));
    }
    handle
}

fn rule_module_traffic(state: &SharedState, supervisor: &Supervisor) {
    supervisor.serve_gateways(
        NetworkPolicyOf(state.network.clone()),
        tokio::runtime::Handle::current(),
        folder_roots(state),
    );
    supervisor.rule_sockets_with(Arc::new(NetworkSockets(state.network.clone())));
    supervisor.guard_own_ports(own_ports_of(state.network.clone()));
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

// A plain thread: the runtime waits for its own blocking tasks when it ends, and
// one that compiles a module would keep a server from stopping.
fn start_modules(state: &SharedState, supervisor: &Arc<Supervisor>) {
    learn_public_address(state.clone());
    keep_lists_ahead(state);
    let enabled = enabled_in(&state.settings);
    supervisor.expect_enabled(&*enabled);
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
    sections::warm_up(state.clone());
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
