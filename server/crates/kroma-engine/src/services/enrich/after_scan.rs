use std::thread;

use tracing::info;

use crate::infra::events::ServerEvent;
use crate::infra::or_warn::OrWarn as _;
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
        let reindexed = search.reindex_from_db(&eng.pool);
        let reindexed = reindexed.or_warn("search reindex after enrichment failed");
        let _ = reindexed.map(|()| info!("search index rebuilt after enrichment"));
    });
}
