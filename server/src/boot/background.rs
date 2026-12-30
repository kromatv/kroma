//! The long-running work started once the state exists. At once, what waits for
//! something to do: the reapers that reclaim sessions and transcodes, the sweep
//! that settles the rooms people watch together in, the job scheduler and the
//! pipeline stages a restart cut short. Then, once the program and the database
//! are in memory, the homes of whoever comes first, and what reads the disk and
//! nobody waits for: metadata probing, the search index, the programs the server
//! runs, the one-off upgrade tasks, the artwork renditions already cut listed
//! once, and the modules' frontends hashed ahead of the first list.

use kroma_engine::{i18n, infra, services, state};
use kroma_module_supervisor::Supervisor;

use super::wiring::enabled_in;
use super::{profiling, scan, startup, warm::FirstPass};

/// Start everything that runs for the life of the process and does not read the
/// disk before there is something to do, once a call to a module waits for it,
/// and read the two small things every page asks for: what the modules declare
/// and the messages of each language.
pub fn spawn(state: &state::SharedState, supervisor: &Supervisor) {
    supervisor.expect_enabled(&*enabled_in(&state.settings));
    read_what_a_page_asks_first(state.clone());
    state.hls.spawn_reaper();
    state
        .playback
        .spawn_reaper(state.db.clone(), state.events.clone());
    state.cast.spawn_reaper(state.events.clone());
    state.viewings.spawn_reaper();
    state.together.spawn_sweep(state);
    state.metrics.spawn_sampler();
    state.network.clone().spawn_flusher();
    state.progress.clone().spawn_writer();
    services::web_builds::spawn(&state.config);
    state.jobs.clone().spawn_scheduler(state.clone());
    state.jobs.clone().resume_interrupted(state.clone());
}

/// Start the work that reads the disk once `first` is over, the homes of the
/// viewers seen last before the rest and the owed walk of `plan` last: until
/// then the disk is for whoever asks the server for a page.
pub async fn read_the_disk_after(first: FirstPass, state: state::SharedState, plan: scan::Plan) {
    first.over().await;
    services::sections::warm_up(state.clone());
    tokio::spawn(profiling::keep_history(
        state.config.data_dir.join("perf.db"),
    ));
    infra::probe::spawn_probe_pass(infra::probe::Probing::of(&state), state.activity.clone());
    services::search::spawn_reindex(state.clone());
    spawn_programs_asked(state.clone());
    spawn_upgrade_tasks(state.clone());
    infra::image::hold_cut_renditions(state.config.data_dir.clone());
    services::pictures_beside::put_side_by_side(&state);
    services::pictures_kept::keep_in_memory(&state);
    spawn_listings_ahead(state.clone());
    plan.deferred(&state);
}

fn read_what_a_page_asks_first(state: state::SharedState) {
    tokio::task::spawn_blocking(move || kroma_module_supervisor::installed::manifests(&state));
    tokio::task::spawn_blocking(i18n::load);
}

// `ask_ffmpeg` shells out to make each candidate device encode a test frame, so
// it must not sit in the request that starts the first session - and the
// operator gets the verdict in the log at boot rather than after a playback
// fails.
fn spawn_programs_asked(state: state::SharedState) {
    tokio::task::spawn_blocking(move || {
        startup::look_for_programs(&state.config, &state.ffprobe);
        kroma_media::hls::ask_ffmpeg();
    });
}

fn spawn_listings_ahead(state: state::SharedState) {
    tokio::task::spawn_blocking(move || {
        kroma_perf::job("modules.listings", || {
            kroma_module_supervisor::installed::read_listings_ahead(&state)
        })
    });
}

fn spawn_upgrade_tasks(state: state::SharedState) {
    tokio::task::spawn_blocking(move || {
        services::upgrade_tasks::run_pending(&state, services::upgrade_tasks::TASKS)
            .unwrap_or_else(|e| tracing::warn!("the upgrade tasks could not run: {e:#}"));
    });
}
