//! Stopping: what asks for it, the time the running jobs and the open
//! connections are given to end, and what is written before the process goes.

use std::future::{pending, Future, IntoFuture};
use std::net::SocketAddr;
use std::sync::Arc;
use std::time::Duration;

use anyhow::Context;
use axum::Router;
use axum::serve::{ListenerExt, TapIo};
use kroma_engine::state::SharedState;
use kroma_module_supervisor::Supervisor;
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::Notify;
use tracing::{info, warn};

use super::answering::Answering;

const ANSWERS_DRAIN: Duration = Duration::from_secs(10);
const BODIES_DRAIN: Duration = Duration::from_secs(1);
const JOBS_DRAIN: Duration = Duration::from_secs(15);
const LOOK_EVERY: Duration = Duration::from_millis(200);

/// Resolves once a signal, or an update that needs a restart, asks this process
/// to stop.
pub async fn signalled() {
    tokio::select! {
        _ = tokio::signal::ctrl_c() => {}
        () = terminated() => {}
        () = kroma_engine::services::updates::wait_for_restart() => {}
    }
    info!("shutdown signal received");
}

#[cfg(unix)]
async fn terminated() {
    use tokio::signal::unix::{SignalKind, signal};
    let Ok(mut terminate) = signal(SignalKind::terminate()) else { return pending().await };
    terminate.recv().await;
}

#[cfg(not(unix))]
async fn terminated() {
    pending().await
}

/// Serves `app` on `listener` until `stop` resolves, then takes no other request
/// and lets those in flight end: ten seconds at most for an answer to begin, one
/// more for what is left of it. A film is sent at the pace of whoever watches
/// it, and everybody else waits for the server to be back.
pub async fn serve_until(
    listener: TcpListener,
    app: Router,
    stop: impl Future<Output = ()> + Send + 'static,
) -> anyhow::Result<()> {
    let (answering, stopping) = (Answering::default(), Arc::new(Notify::new()));
    let asked = stopping.clone();
    let app = answering.followed(app);
    let service = app.into_make_service_with_connect_info::<SocketAddr>();
    let server = axum::serve(answering_at_once(listener), service).with_graceful_shutdown(async move {
        stop.await;
        asked.notify_one();
    });
    until_drained(server, time_given(&stopping, &answering))
        .await
        .context("server error")
}

fn answering_at_once(
    listener: TcpListener,
) -> TapIo<TcpListener, impl FnMut(&mut TcpStream) + Send + 'static> {
    listener.tap_io(|stream| {
        let _ = stream.set_nodelay(true);
    })
}

async fn until_drained(
    server: impl IntoFuture<Output = std::io::Result<()>>,
    time_given: impl Future<Output = ()>,
) -> std::io::Result<()> {
    tokio::select! {
        served = server => served,
        () = time_given => {
            info!("connections still open after the drain window; stopping anyway");
            Ok(())
        }
    }
}

async fn time_given(stopping: &Notify, answering: &Answering) {
    stopping.notified().await;
    answering.over(ANSWERS_DRAIN).await;
    tokio::time::sleep(BODIES_DRAIN).await;
}

/// Cancels the running jobs, gives them time to end, then stops every module,
/// each running its own shutdown hooks. Requests are still answered meanwhile.
pub async fn stop_work(state: &SharedState, supervisor: Arc<Supervisor>) {
    info!("shutting down: cancelling running jobs + stopping modules");
    state.jobs.interrupt_all();
    until_idle(|| state.jobs.running_count()).await;
    let _ = tokio::task::spawn_blocking(move || supervisor.stop_all()).await;
}

async fn until_idle(running: impl Fn() -> usize) {
    let ended = async {
        while running() > 0 {
            tokio::time::sleep(LOOK_EVERY).await;
        }
    };
    let _ = tokio::time::timeout(JOBS_DRAIN, ended).await;
}

/// Writes the network tallies and the resume positions still held in memory.
pub async fn write_what_is_pending(state: &SharedState) {
    let (network, progress) = (state.network.clone(), state.progress.clone());
    let written = tokio::task::spawn_blocking(move || {
        let (tallies, positions) = (network.flush(), progress.flush());
        [("the last network tallies", tallies), ("the last resume positions", positions)]
    });
    for (what, written) in written.await.into_iter().flatten() {
        if let Err(error) = written {
            warn!("{what} could not be written: {error:#}");
        }
    }
}

#[cfg(test)]
mod tests;
