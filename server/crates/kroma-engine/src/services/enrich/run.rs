use std::collections::HashSet;
use std::thread::{self, ScopedJoinHandle};
use std::time::Duration;

use tracing::info;

use crate::db::{self, metadata_core};
use crate::infra::or_warn::OrWarn as _;
use crate::model::{MediaItem, Show};
use crate::services::activity;
use crate::state::SharedState;

use super::after_scan::spawn;
use super::engine::engine_for;
use super::jobs::{build_jobs, Job};
use super::pass::{EnrichSummary, Pass};
use super::pins::{lead_for, load_pins};
use super::process::{process_job, Outcome};

const POLLED_EVERY: Duration = Duration::from_millis(250);

/// Returns immediately; work proceeds on detached threads.
///
/// Only the titles with a TMDB call to make, because this runs after every scan
/// and one imported film must not re-resolve the whole catalog: a title that
/// matched and kept its art is left alone, and so is a show whose episodes the
/// scan did not move. The sweep that does revisit everything is the nightly
/// `pipeline.metadata` stage.
pub fn maybe_spawn(state: &SharedState, changed_shows: &HashSet<String>) {
    let Some(api_key) = state.config.tmdb_api_key.clone() else {
        return;
    };
    if !state.config.tmdb_enrich {
        return;
    }
    let jobs = jobs_after_scan(state, changed_shows)
        .or_warn("could not read the catalog; enrichment waits for the nightly stage")
        .unwrap_or_default();
    if jobs.is_empty() {
        return;
    }
    let total = jobs.len();
    info!(titles = total, "starting background TMDB enrichment");
    activity::enrich_started(&state.activity, total);
    spawn(state, engine_for(state, api_key), jobs);
}

pub(super) fn jobs_after_scan(
    state: &SharedState,
    changed_shows: &HashSet<String>,
) -> anyhow::Result<Vec<Job>> {
    let items = db::list_items(&state.db, None)?;
    let shows = db::list_shows(&state.db, None)?;
    let mut jobs = build_jobs(
        &items,
        &shows,
        &load_pins(&state.db),
        &state.config.data_dir,
    );
    jobs.retain(|job| job.fetches(changed_shows));
    Ok(jobs)
}

/// Idempotent. A TMDB *miss* returns `Ok` so the ledger records it done and does
/// not retry it every run; `Err` means a real write failure.
pub fn enrich_one(state: &SharedState, id: &str, is_show: bool) -> anyhow::Result<()> {
    let Some(api_key) = state.config.tmdb_api_key.clone() else {
        return Ok(());
    };
    let job = if is_show {
        show_job(state, id)?
    } else {
        movie_job(state, id)?
    };
    let outcome = job.map(|job| process_job(&engine_for(state, api_key), job));
    if outcome == Some(Outcome::Failed) {
        anyhow::bail!("failed to store metadata for {id}");
    }
    Ok(())
}

fn show_job(state: &SharedState, id: &str) -> anyhow::Result<Option<Job>> {
    let detail = db::get_show(&state.db, id)?;
    Ok(detail.map(|detail| {
        let lead = lead_for(state, metadata_core::SHOW, id);
        Job::led(&detail.show, lead, &state.config.data_dir)
    }))
}

fn movie_job(state: &SharedState, id: &str) -> anyhow::Result<Option<Job>> {
    let movie = db::get_item(&state.db, id)?;
    Ok(movie.map(|movie| {
        let lead = lead_for(state, metadata_core::ITEM, id);
        Job::led(&movie, lead, &state.config.data_dir)
    }))
}

/// Blocks the caller, reporting through `progress` and stopping early when
/// `cancelled()` returns true. Ignores the `tmdb_enrich` toggle: it is an
/// explicit admin action.
pub fn run_tracked(
    state: &SharedState,
    items: &[MediaItem],
    shows: &[Show],
    progress: impl Fn(usize, usize),
    cancelled: impl Fn() -> bool,
) -> EnrichSummary {
    let jobs = build_jobs(items, shows, &load_pins(&state.db), &state.config.data_dir);
    let total = jobs.len();
    let Some(api_key) = state.config.tmdb_api_key.clone().filter(|_| total > 0) else {
        return EnrichSummary {
            total,
            ..EnrichSummary::default()
        };
    };
    let eng = engine_for(state, api_key);
    let pass = Pass::new(&eng, None, jobs);
    pass.run(|workers| {
        while_busy(workers, || {
            progress(pass.processed(), total);
            if cancelled() {
                pass.cancel();
            }
        });
    });
    progress(pass.processed(), total);
    pass.summary()
}

fn while_busy(workers: &[ScopedJoinHandle<'_, ()>], look: impl Fn()) {
    let mut busy = true;
    while busy {
        thread::sleep(POLLED_EVERY);
        look();
        busy = !workers.iter().all(ScopedJoinHandle::is_finished);
    }
}
