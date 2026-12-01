use std::sync::Mutex;
use std::sync::atomic::Ordering;
use std::thread;

use tracing::{info, warn};

use crate::infra::events::ServerEvent;
use crate::services::activity::{self, Shared as Activity};
use crate::state::SharedState;

use super::engine::{Counters, Engine};
use super::jobs::Job;
use super::process::process_job;
use super::run::workers;

const MEASURED_AS: &str = "metadata.after_scan";

struct Pass<'p> {
    eng: &'p Engine,
    activity: &'p Activity,
    queue: Mutex<Vec<Job>>,
    counters: Counters,
    total: usize,
}

impl Pass<'_> {
    fn work(&self) {
        while let Some(job) = self.next() {
            process_job(
                self.eng,
                &self.counters,
                self.total,
                Some(self.activity),
                job,
            );
        }
    }

    fn next(&self) -> Option<Job> {
        self.queue.lock().unwrap().pop()
    }
}

pub(super) fn spawn(state: &SharedState, eng: Engine, jobs: Vec<Job>) {
    let (activity, search) = (state.activity.clone(), state.search.clone());
    thread::spawn(move || {
        let total = jobs.len();
        let resolved = kroma_perf::job(MEASURED_AS, || drain(&eng, &activity, jobs));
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

fn drain(eng: &Engine, activity: &Activity, jobs: Vec<Job>) -> usize {
    let pass = Pass {
        eng,
        activity,
        total: jobs.len(),
        queue: Mutex::new(jobs),
        counters: Counters::default(),
    };
    thread::scope(|scope| {
        let handles: Vec<_> = (0..workers().min(pass.total.max(1)))
            .map(|_| scope.spawn(kroma_perf::carry(|| pass.work())))
            .collect();
        for handle in handles {
            let _ = handle.join();
        }
    });
    pass.counters.resolved.load(Ordering::Relaxed)
}
