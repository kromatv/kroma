use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex};
use std::time::{Duration, Instant};

use kroma_primitives::now_ms;
use tracing::{info, warn};

use super::here::{Here, Standing};
use super::made::{Kept, Made};
use super::recipe::Recipe;
use super::transfer::Transfer;
use super::{Readiness, job, lock, shelf};

/// How long a download that could not be made one way goes the other.
pub(super) const RETRY_AFTER: Duration = Duration::from_secs(10 * 60);

pub(super) struct Store {
    pub(super) root: PathBuf,
    pub(super) here: Here,
    pub(super) jobs: Mutex<HashMap<String, Job>>,
    used: Mutex<HashMap<String, Instant>>,
    pub(super) turn: Mutex<()>,
    passes: AtomicU64,
}

/// A download to make, and the name it goes by on the shelf.
pub(super) struct Order {
    pub(super) key: String,
    pub(super) recipe: Recipe,
}

pub(super) enum Job {
    Running {
        duration_ms: Option<u64>,
        pass: Option<u64>,
    },
    /// The film is gone through, by this process.
    Learning,
    Failed(Instant),
}

impl Store {
    /// The downloads under `root`, created where missing.
    pub(super) fn open(root: PathBuf) -> Self {
        let _ = std::fs::create_dir_all(&root);
        shelf::clear_work(&root);
        Self {
            here: Here::new(&root),
            root,
            jobs: Mutex::default(),
            used: Mutex::default(),
            turn: Mutex::new(()),
            passes: AtomicU64::new(now_ms().unsigned_abs()),
        }
    }

    pub(super) fn ready(self: &Arc<Self>, recipe: &Recipe) -> Option<Made> {
        let key = shelf::key(recipe)?;
        let path = shelf::finished(&self.root, &key);
        if let Some(pass) = shelf::pass_of(&path) {
            self.mark_used(&key);
            let tag = shelf::tag(&key, pass);
            return Some(Made { tag, kept: Kept::File(path) });
        }
        let Standing::Ready(whole, bytes) = self.here.standing(&key, recipe) else {
            return None;
        };
        let (store, film) = (self.clone(), recipe.input.clone());
        Some(Made::here(Transfer { store, key, film, whole }, bytes))
    }

    pub(super) fn discard(&self, recipe: &Recipe) {
        let Some(key) = shelf::key(recipe) else { return };
        shelf::remove(&shelf::finished(&self.root, &key));
        lock(&self.used).remove(&key);
        self.here.forget(&key);
    }

    pub(super) fn clear_idle(&self) -> usize {
        let idle = self.doomed(0, 0);
        idle.iter().for_each(|path| shelf::remove(path));
        idle.len()
    }

    pub(super) fn prepare(self: Arc<Self>, recipe: Recipe, budget: u64) -> Readiness {
        let Some(key) = shelf::key(&recipe) else {
            return Readiness::StreamOnly;
        };
        if let Some(standing) = self.standing(&lock(&self.jobs), &key) {
            return standing;
        }
        match self.here.standing(&key, &recipe) {
            Standing::Ready(_, bytes) => Readiness::Ready { bytes },
            Standing::Unknown => self.begin(Order { key, recipe }, Job::Learning),
            Standing::Left => self.make(Order { key, recipe }, budget),
        }
    }

    fn make(self: Arc<Self>, order: Order, budget: u64) -> Readiness {
        let room = std::fs::metadata(&order.recipe.input).map_or(0, |meta| meta.len());
        if room > shelf::cap(budget) {
            return Readiness::StreamOnly;
        }
        shelf::set_aside(self.doomed(room, budget), &shelf::leaving(&self.root, &order.key));
        let running = Job::Running { duration_ms: order.recipe.duration_ms, pass: None };
        self.begin(order, running)
    }

    fn begin(self: Arc<Self>, order: Order, job: Job) -> Readiness {
        let is_learning = matches!(job, Job::Learning);
        let mut jobs = lock(&self.jobs);
        if let Some(standing) = self.standing(&jobs, &order.key) {
            return standing;
        }
        jobs.insert(order.key.clone(), job);
        drop(jobs);
        if is_learning { job::learn(self, order) } else { job::start(self, order) }
        Readiness::Preparing {
            progress: None,
            follow: false,
        }
    }

    pub(super) fn begin_pass(&self, key: &str) -> u64 {
        let pass = self.passes.fetch_add(1, Ordering::Relaxed);
        if let Some(Job::Running { pass: current, .. }) = lock(&self.jobs).get_mut(key) {
            *current = Some(pass);
        }
        pass
    }

    pub(super) fn standing(&self, jobs: &HashMap<String, Job>, key: &str) -> Option<Readiness> {
        let path = shelf::finished(&self.root, key);
        if let Ok(meta) = std::fs::metadata(&path) {
            self.mark_used(key);
            return Some(Readiness::Ready { bytes: meta.len() });
        }
        match jobs.get(key)? {
            Job::Running { duration_ms, pass } => Some(Readiness::Preparing {
                progress: self.progress(key, *duration_ms),
                follow: pass.is_some_and(|pass| shelf::written(&self.root, key, pass).is_file()),
            }),
            Job::Learning => Some(Readiness::Preparing {
                progress: self.here.known(key),
                follow: false,
            }),
            Job::Failed(at) => (at.elapsed() < RETRY_AFTER).then_some(Readiness::StreamOnly),
        }
    }

    pub(super) fn progress(&self, key: &str, duration_ms: Option<u64>) -> Option<f64> {
        let written = crate::hls::progress::read(&shelf::work(&self.root, key))?;
        let total = duration_ms.filter(|ms| *ms > 0)?;
        Some((written.out_time_ms as f64 / total as f64).clamp(0.0, 1.0))
    }

    pub(super) fn doomed(&self, room: u64, budget: u64) -> Vec<PathBuf> {
        let kept = shelf::kept(&self.root, &lock(&self.used));
        shelf::doomed(kept, room, budget)
    }

    pub(super) fn mark_used(&self, key: &str) {
        lock(&self.used).insert(key.to_owned(), Instant::now());
    }

    pub(super) fn learned(&self, key: &str, outcome: Result<(), String>) {
        if let Err(error) = outcome {
            self.here.refuse(key, &error);
        }
        lock(&self.jobs).remove(key);
    }

    pub(super) fn finish(&self, key: &str, outcome: Result<(), String>) {
        let mut jobs = lock(&self.jobs);
        match outcome {
            Ok(()) => {
                info!(key, "a download is ready to be fetched");
                jobs.remove(key);
                self.mark_used(key);
            }
            Err(error) => {
                warn!(key, %error, "a download could not be made ahead; it streams instead");
                jobs.insert(key.to_owned(), Job::Failed(Instant::now()));
            }
        }
    }
}

#[cfg(test)]
mod tests;
