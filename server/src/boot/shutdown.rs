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

/// Listens for the signals that ask this process to stop from this call on, not
/// from the first time the answer is waited for: until something listens, a
/// signal ends the process where it is. Resolves once one arrives, or an update
/// needs a restart.
pub fn signalled() -> impl Future<Output = ()> + Send + 'static {
    let asked = asked_from_outside();
    async move {
        tokio::select! {
            () = asked => {}
            () = kroma_engine::services::updates::wait_for_restart() => {}
        }
        info!("shutdown signal received");
    }
}

#[cfg(unix)]
fn asked_from_outside() -> impl Future<Output = ()> + Send + 'static {
    use tokio::signal::unix::SignalKind;
    let (interrupted, terminated) = (next(SignalKind::interrupt()), next(SignalKind::terminate()));
    async move {
        tokio::select! {
            () = interrupted => {}
            () = terminated => {}
        }
    }
}

#[cfg(unix)]
fn next(kind: tokio::signal::unix::SignalKind) -> impl Future<Output = ()> + Send + 'static {
    let heard = tokio::signal::unix::signal(kind);
    async move {
        let Ok(mut heard) = heard else {
            return pending().await;
        };
        heard.recv().await;
    }
}

#[cfg(not(unix))]
async fn asked_from_outside() {
    let _ = tokio::signal::ctrl_c().await;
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
    let running = state.jobs.running_names();
    info!(%running, "shutting down: cancelling running jobs + stopping modules");
    state.jobs.interrupt_all();
    until_idle(|| state.jobs.running_count()).await;
    let _ = tokio::task::spawn_blocking(move || supervisor.stop_all()).await;
    info!("the jobs and the modules have stopped");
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
