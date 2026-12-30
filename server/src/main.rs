//! KROMA a self-hosted, direct-play media streaming server.
//!
//! Scans a media library into SQLite, exposes it over a JSON REST API, and
//! range-streams the original files. It never transcodes; `ffprobe` only reads
//! metadata.
//!
//! This is the composition root, and the whole of it: config, database, state,
//! background work, serve. Everything it builds lives under `boot/`, and none of
//! it names a module.

// Request guards use the axum `Response` as their Err type so handlers can `?`.
#![allow(clippy::result_large_err)]
// The hot-patch loop stands in for boot::serve, so the HTTPS and TLS path that
// one owns is unreachable in that build and only in that build.
#![cfg_attr(feature = "hotpatch", allow(dead_code))]

/// The version this binary reports everywhere: CI stamps `KROMA_VERSION`, and a
/// local build derives it from the newest release tag (see `build.rs`).
pub const VERSION: &str = env!("KROMA_VERSION");

/// The CI build number this binary carries, `0` for a local build.
pub const BUILD: &str = env!("KROMA_BUILD");

mod api;
mod boot;

use kroma_copy as _;

// Only `api/test_support` reaches the config through the crate root.
#[cfg(test)]
use kroma_config as config;
use kroma_config::Config;
// Re-exported under `crate::*` because the whole `api/` tree reaches the engine
// through the binary's own paths.
use kroma_db as db;
use kroma_engine::{i18n, infra, model, services, state};

// musl's global-lock malloc collapses under our thread mix (tokio workers and
// rayon walks); jemalloc removes that contention.
#[cfg(target_os = "linux")]
#[global_allocator]
static GLOBAL: tikv_jemallocator::Jemalloc = tikv_jemallocator::Jemalloc;

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let config = Config::from_env();
    if std::env::args().nth(1).as_deref() == Some("go-back") {
        return boot::startup::go_back(&config);
    }
    let read = boot::warm::spawn(config.db_path());
    boot::startup::outbound();
    #[cfg(target_os = "linux")]
    boot::allocator::spawn_returner();
    // Held for the whole process so buffered log lines flush to disk.
    let log_guard = boot::tracing::init_tracing(&config.logs_dir());
    boot::startup::name_this_build();
    let trial = services::updates::OnTrial::of(&config);
    let ended = boot::trial::watched(trial.clone(), serve(config.clone(), trial, read)).await?;
    let restarts = ended == boot::trial::Ended::GoesBack || services::updates::restart_requested();
    if restarts {
        services::updates::step_aside(&config);
    }
    drop(log_guard);
    std::process::exit(if restarts { services::updates::RESTART_EXIT_CODE } else { 0 });
}

async fn serve(
    config: Config,
    trial: Option<services::updates::OnTrial>,
    read: boot::warm::FirstPass,
) -> anyhow::Result<()> {
    let addr = config.socket_addr();
    #[cfg(not(feature = "hotpatch"))]
    let listener = boot::serve::listen(addr).await?;
    let parts = boot::state::Parts::open(config, &read)?;

    // The startup walk stats every file in every library, which on a network
    // mount is seconds to minutes and all of it latency. A server that already
    // has an index serves it and rescans behind the open port.
    let plan = boot::scan::plan(&parts.db, &parts.config, &parts.settings)?;

    let (state, supervisor) = boot::state::build(parts);
    boot::profiling::start(&state, &supervisor);
    services::updates::recover(&state)?;
    plan.applied(&state);

    boot::background::spawn(&state, &supervisor);
    tokio::spawn(boot::background::read_the_disk_after(
        read.clone(),
        state.clone(),
        plan,
    ));
    if let Some(trial) = trial {
        tokio::spawn(trial.passes_by_serving());
    }

    #[cfg(feature = "hotpatch")]
    return boot::hot::run(state, supervisor, addr).await;
    #[cfg(not(feature = "hotpatch"))]
    boot::serve::run(state, supervisor, (listener, read)).await
}
