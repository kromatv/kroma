//! The long-running work started once the state exists: metadata probing, the
//! search index, the reapers that reclaim sessions and transcodes, the sweep
//! that settles the rooms people watch together in, the job
//! scheduler and the pipeline stages a restart cut short, the one-off upgrade
//! tasks, the database kept in the kernel's cache, the artwork renditions
//! already cut listed once, the modules' frontends hashed ahead of the first
//! list, and bringing the installed modules up.

use kroma_engine::{infra, services, state};

/// Start everything that runs for the life of the process. Ordered only where
/// it matters: the modules come up last, so the services they resolve are all
/// already running.
pub async fn spawn(state: &state::SharedState) {
    infra::probe::spawn_probe_pass(infra::probe::Probing::of(state), state.activity.clone());

    services::search::spawn_reindex(state.clone());

    state.hls.spawn_reaper();
    // Shells out to make each candidate device encode a test frame, so it must
    // not sit in the request that starts the first session - and the operator
    // gets the verdict in the log at boot rather than after a playback fails.
    tokio::task::spawn_blocking(kroma_media::hls::prime_hwaccel);
    state
        .playback
        .spawn_reaper(state.db.clone(), state.events.clone());
    state.cast.spawn_reaper(state.events.clone());
    state.viewings.spawn_reaper();
    state.together.spawn_sweep(state);
    state.metrics.spawn_sampler();
    state.network.clone().spawn_flusher();
    state.progress.clone().spawn_writer();
    state.jobs.clone().spawn_scheduler(state.clone());
    state.jobs.clone().resume_interrupted(state.clone());
    spawn_upgrade_tasks(state.clone());
    super::warm_database::spawn(state.config.db_path());
    infra::image::hold_cut_renditions(state.config.data_dir.clone());
    spawn_frontend_hashes(state.clone());

    kroma_module_kernel::apply_enabled_states(state).await;
}

fn spawn_frontend_hashes(state: state::SharedState) {
    tokio::task::spawn_blocking(move || {
        kroma_perf::job("modules.frontends", || {
            kroma_module_kernel::hash_frontends(&state)
        })
    });
}

fn spawn_upgrade_tasks(state: state::SharedState) {
    tokio::task::spawn_blocking(move || {
        let tasks = services::upgrade_tasks::TASKS;
        if let Err(e) = services::upgrade_tasks::run_pending(&state, tasks) {
            tracing::warn!("the upgrade tasks could not run: {e:#}");
        }
    });
}
