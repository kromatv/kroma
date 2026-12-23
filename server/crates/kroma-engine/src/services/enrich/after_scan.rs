use std::thread;

use tracing::{info, warn};

use crate::infra::events::ServerEvent;
use crate::services::activity;
use crate::state::SharedState;

use super::engine::Engine;
use super::jobs::Job;
use super::pass::Pass;

const MEASURED_AS: &str = "metadata.after_scan";

pub(super) fn spawn(state: &SharedState, eng: Engine, jobs: Vec<Job>) {
    let (activity, search) = (state.activity.clone(), state.search.clone());
    thread::spawn(move || {
        let pass = Pass::new(&eng, Some(&activity), jobs);
        kroma_perf::job(MEASURED_AS, || pass.run(|_| ()));
        let done = pass.summary();
        let (resolved, total) = (done.resolved, done.total);
        activity::enrich_completed(&activity);
        info!(resolved, total, "TMDB enrichment complete");
        eng.bus
            .publish(ServerEvent::EnrichCompleted { resolved, total });
        match search.reindex_from_db(&eng.pool) {
            Ok(()) => info!("search index rebuilt after enrichment"),
            Err(e) => warn!(error = %e, "search reindex after enrichment failed"),
        }
    });
}
