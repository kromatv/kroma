use std::sync::atomic::{AtomicBool, AtomicUsize, Ordering};
use std::sync::Mutex;
use std::thread::{self, ScopedJoinHandle};

use crate::infra::events::ServerEvent;
use crate::services::activity::{self, Shared as Activity};

use super::engine::Engine;
use super::jobs::Job;
use super::process::{process_job, Outcome};

const ANNOUNCED_EVERY: usize = 25;

pub(super) struct Pass<'p> {
    eng: &'p Engine,
    activity: Option<&'p Activity>,
    queue: Mutex<Vec<Job>>,
    total: usize,
    counters: Counters,
    cancelled: AtomicBool,
}

#[derive(Default)]
struct Counters {
    processed: AtomicUsize,
    resolved: AtomicUsize,
    missed: AtomicUsize,
    failed: AtomicUsize,
}

#[derive(Default)]
pub struct EnrichSummary {
    pub total: usize,
    pub resolved: usize,
    pub missed: usize,
    pub failed: usize,
    pub cancelled: bool,
}

// TMDB allows ~50 rps; every worker is another SQLite writer.
pub(super) fn workers() -> usize {
    kroma_media::machine::cores().clamp(2, 8)
}

impl<'p> Pass<'p> {
    pub(super) fn new(eng: &'p Engine, activity: Option<&'p Activity>, jobs: Vec<Job>) -> Self {
        Self {
            eng,
            activity,
            total: jobs.len(),
            queue: Mutex::new(jobs),
            counters: Counters::default(),
            cancelled: AtomicBool::new(false),
        }
    }

    pub(super) fn run(&self, watch: impl FnOnce(&[ScopedJoinHandle<'_, ()>])) {
        thread::scope(|scope| {
            let handles: Vec<_> = (0..workers().min(self.total.max(1)))
                .map(|_| scope.spawn(kroma_perf::carry(|| self.work())))
                .collect();
            watch(&handles);
            for handle in handles {
                let _ = handle.join();
            }
        });
    }

    pub(super) fn cancel(&self) {
        self.cancelled.store(true, Ordering::Relaxed);
    }

    pub(super) fn processed(&self) -> usize {
        self.counters.processed.load(Ordering::Relaxed)
    }

    pub(super) fn summary(&self) -> EnrichSummary {
        EnrichSummary {
            total: self.total,
            resolved: self.counters.resolved.load(Ordering::Relaxed),
            missed: self.counters.missed.load(Ordering::Relaxed),
            failed: self.counters.failed.load(Ordering::Relaxed),
            cancelled: self.cancelled.load(Ordering::Relaxed),
        }
    }

    fn work(&self) {
        while let Some(job) = self.next() {
            self.count(process_job(self.eng, job));
        }
    }

    fn next(&self) -> Option<Job> {
        let is_going = !self.cancelled.load(Ordering::Relaxed);
        is_going.then(|| self.queue.lock().unwrap().pop()).flatten()
    }

    fn count(&self, outcome: Outcome) {
        let counter = match outcome {
            Outcome::Resolved => &self.counters.resolved,
            Outcome::Missed => &self.counters.missed,
            Outcome::Failed => &self.counters.failed,
        };
        counter.fetch_add(1, Ordering::Relaxed);
        let done = self.counters.processed.fetch_add(1, Ordering::Relaxed) + 1;
        if let Some(activity) = self.activity {
            activity::enrich_progress(activity, done);
            self.announce(done);
        }
    }

    fn announce(&self, done: usize) {
        let total = self.total;
        let progress = ServerEvent::EnrichProgress { done, total };
        let is_told = done.is_multiple_of(ANNOUNCED_EVERY);
        let _ = is_told.then(|| self.eng.bus.publish(progress));
    }
}
