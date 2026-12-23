//! The startup library walk. It stats every file in every library, which on a
//! network mount is latency measured in seconds, so a server that already has
//! an index serves it and rescans behind the open port (see `spawn_startup_scan`).

use anyhow::Context;
use kroma_db as db;
use kroma_engine::infra::events::ServerEvent;
use kroma_engine::{infra, services, state};
use tracing::{info, warn};

/// What the boot decided about the startup walk: either it already ran (a
/// server with nothing indexed has to wait for it), or it is owed once the port
/// is open.
pub enum Plan {
    /// The walk ran synchronously; this is what it produced.
    Applied(Box<services::scan::ScanData>),
    /// The walk ran and found nothing where a configured library should be, or
    /// the saved library list could not be read and no walk ran, so nothing
    /// was written. There is no catalog to announce, but the watcher still
    /// starts: it is what notices the mount coming back.
    Offline,
    /// The stored index is being served; the walk runs behind the open port.
    Deferred,
}

impl Plan {
    /// Feed a scan that already ran into the state it configures.
    pub fn applied(&self, state: &state::SharedState) {
        match self {
            Plan::Applied(data) => apply_startup_scan(state, data),
            Plan::Offline => infra::watch::spawn(state.clone(), 0),
            Plan::Deferred => {}
        }
    }

    /// Start the deferred walk. Called after the port is open, never before.
    pub fn deferred(self, state: &state::SharedState) {
        if matches!(self, Plan::Deferred) {
            spawn_startup_scan(state.clone());
        }
    }
}

/// Decide whether the walk can wait. A server with an index serves it and
/// rescans behind the port; a server with nothing to serve waits for the walk.
pub fn plan(
    db: &db::Pool,
    config: &kroma_config::Config,
    settings: &services::settings::Settings,
) -> anyhow::Result<Plan> {
    // Written before the definitions are read, because with nothing configured
    // the definitions ARE the demo library and a scan of folders that do not
    // exist yet would find nothing.
    if demo_media_wanted(config, settings) {
        services::demo::media::ensure(&config.data_dir);
    }
    let indexed = db::counts(db).map(|(_, items, _)| items).unwrap_or(0);
    if indexed > 0 {
        info!(
            items = indexed,
            "serving the stored index; rescanning after the port opens"
        );
        return Ok(Plan::Deferred);
    }
    let turn = services::scan::WalkTurn::wait();
    let library_defs = match services::settings::library_defs(settings, config) {
        Ok(library_defs) => library_defs,
        Err(_) => {
            let unreadable = services::settings::unreadable_list_failure(db);
            warn!(error = %unreadable, "no startup scan; serving an empty catalog");
            return Ok(Plan::Offline);
        }
    };
    let scanned = startup_scan(&turn, db, &library_defs, &mut services::scan::uninterrupted)?;
    Ok(match scanned {
        services::scan::Scanned::Applied(data) => Plan::Applied(data),
        services::scan::Scanned::MountOffline { .. }
        | services::scan::Scanned::Cancelled { .. } => Plan::Offline,
    })
}

// Only for a server with no library of its own: nothing configured, nothing
// persisted, and the operator has not turned it off (`KROMA_DEMO_MEDIA=0`).
fn demo_media_wanted(
    config: &kroma_config::Config,
    settings: &services::settings::Settings,
) -> bool {
    if !config.demo_media {
        return false;
    }
    config.media_dirs.is_empty()
        && config.movies_dirs.is_empty()
        && config.series_dirs.is_empty()
        && matches!(services::settings::stored_library_defs(settings), Ok(None))
}

// Phase 1: walk + stat only, no ffprobe; codecs/duration/HDR fill in later.
fn startup_scan(
    turn: &services::scan::WalkTurn,
    db: &db::Pool,
    library_defs: &[services::settings::LibraryDef],
    after_batch: &mut services::scan::AfterBatch<'_>,
) -> anyhow::Result<services::scan::Scanned> {
    let walk = services::scan::LibrariesToWalk {
        turn,
        db,
        defs: library_defs,
    };
    let scanned = services::scan::walk_libraries(walk, after_batch)
        .context("failed to persist library")?;
    Ok(match scanned {
        services::scan::Scanned::Applied(data) => index_ready(data),
        stored => stored,
    })
}

fn index_ready(data: Box<services::scan::ScanData>) -> services::scan::Scanned {
    info!(
        libraries = data.libraries.len(),
        shows = data.shows.len(),
        items = data.items.len(),
        "library index ready (phase 1)"
    );
    services::scan::Scanned::Applied(data)
}

fn apply_startup_scan(state: &state::SharedState, data: &services::scan::ScanData) {
    settled(state, data);
    services::enrich::maybe_spawn(state, &data.changed_shows);
}

// What the console reports, and the baseline the file watcher stays quiet
// against.
fn settled(state: &state::SharedState, data: &services::scan::ScanData) {
    services::activity::scan_completed(
        &state.activity,
        data.libraries.len(),
        data.shows.len(),
        data.items.len(),
        services::scan::now_iso8601(),
    );
    infra::watch::spawn(state.clone(), infra::watch::signature(data));
}

// The same walk, behind the open port. Blocking (it stats every file), so it
// owns a thread rather than a runtime worker.
fn spawn_startup_scan(state: state::SharedState) {
    state.events.publish(ServerEvent::ScanStarted);
    services::activity::scan_started(&state.activity);
    tokio::task::spawn_blocking(move || rescan(&state));
}

// The watcher starts against no baseline where nothing was applied, so a mount
// coming back is a change.
fn rescan(state: &state::SharedState) {
    let turn = services::scan::WalkTurn::wait();
    let mut announcer = services::scan::BatchAnnouncer::new(&state.events);
    match rescanned(state, &turn, &mut announcer) {
        Some(data) => announce_rescan(state, &data),
        None => {
            services::scan::publish_stored(state, &mut announcer);
            infra::watch::spawn(state.clone(), 0);
        }
    }
}

// A failure prunes no title: what the walk wrote before it failed stays.
fn rescanned(
    state: &state::SharedState,
    turn: &services::scan::WalkTurn,
    announcer: &mut services::scan::BatchAnnouncer<'_>,
) -> Option<Box<services::scan::ScanData>> {
    let scanned = services::settings::library_defs(&state.settings, &state.config)
        .map_err(|_| services::settings::unreadable_list_failure(&state.db))
        .and_then(|library_defs| {
            startup_scan(turn, &state.db, &library_defs, &mut |rows| {
                announcer.wrote(rows);
                std::ops::ControlFlow::Continue(())
            })
        });
    match scanned {
        Ok(services::scan::Scanned::Applied(data)) => Some(data),
        Ok(_) => None,
        Err(e) => {
            warn!(error = %format!("{e:#}"), "startup rescan failed; what it wrote stays and no title was pruned");
            None
        }
    }
}

// The probe pass and the reindex `boot::background` started ran against the
// index as it was BEFORE this walk, so the files it just added need both again.
// Enrichment is in there too, which is why this path does not go through
// `apply_startup_scan`.
fn announce_rescan(state: &state::SharedState, data: &services::scan::ScanData) {
    settled(state, data);
    services::scan::spawn_follow_ups(state, data);
    state.events.publish(ServerEvent::ScanCompleted {
        items: data.items.len(),
        shows: data.shows.len(),
        libraries: data.libraries.len(),
    });
    state.events.publish(ServerEvent::LibraryUpdated);
}

#[cfg(test)]
mod tests;
