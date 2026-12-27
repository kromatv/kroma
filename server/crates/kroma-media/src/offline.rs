//! Downloads a phone keeps: a title remuxed, or re-encoded where the phone
//! cannot decode its picture, made once into a file that is then served like
//! any other, with a length, validators and ranges, so a transfer that breaks
//! picks up where it stopped instead of starting over.
//!
//! One file is made at a time, as a background pass: it waits for the media
//! budget, gives way while someone watches, and reads the disk last. A
//! download need not wait for the pass to end: it can follow the file as it is
//! written, under the same `ETag` the finished file has, so that one that breaks
//! before the end goes on from the finished file.

mod follow;
mod job;
mod made;
mod recipe;
mod shelf;
pub mod small;

use std::collections::HashMap;
use std::path::PathBuf;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use kroma_primitives::now_ms;
use tracing::{info, warn};

pub use follow::Follow;
pub use made::Made;
pub use recipe::{Recipe, Subtitle, Video};

const RETRY_AFTER: Duration = Duration::from_secs(10 * 60);

/// Where one download stands.
#[derive(Clone, Debug, PartialEq)]
pub enum Readiness {
    /// The file is whole and can be served.
    Ready { path: PathBuf, bytes: u64 },
    /// It is being made or waits its turn. `progress` runs from 0 to 1 once the
    /// encoder has said how far it got; `follow` once the file has begun, so a
    /// download can take it as it is written ([`Prepared::follow`]).
    Preparing { progress: Option<f64>, follow: bool },
    /// It is not made here: the source outgrows the budget or the last attempt
    /// failed, so the caller streams it instead.
    StreamOnly,
}

/// The downloads made ahead, kept under one directory.
#[derive(Clone)]
pub struct Prepared(Arc<Store>);

struct Store {
    root: PathBuf,
    jobs: Mutex<HashMap<String, Job>>,
    used: Mutex<HashMap<String, Instant>>,
    turn: Mutex<()>,
    passes: AtomicU64,
}

enum Job {
    Running {
        duration_ms: Option<u64>,
        pass: Option<u64>,
    },
    Failed(Instant),
}

impl Prepared {
    /// The store under `root`, created where missing, with whatever an
    /// interrupted run left half-made cleared away.
    pub fn open(root: PathBuf) -> Self {
        let _ = std::fs::create_dir_all(&root);
        shelf::clear_work(&root);
        Self(Arc::new(Store {
            root,
            jobs: Mutex::default(),
            used: Mutex::default(),
            turn: Mutex::new(()),
            passes: AtomicU64::new(now_ms().unsigned_abs()),
        }))
    }

    /// The small pictures kept beside these downloads.
    pub fn small(&self) -> small::Small {
        small::Small(self.0.clone())
    }

    /// The finished file for `recipe`, or None while it is not made.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn ready(&self, recipe: Recipe) -> Option<Made> {
        self.off_the_reactor(move |store| store.ready(&recipe))
            .await
            .flatten()
    }

    /// Where `recipe` stands, starting its file when nothing is making it.
    /// `budget` caps the bytes kept here, 0 for no cap: files nobody asked for
    /// lately make room first, and a source larger than the whole budget is
    /// streamed instead.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn prepare(&self, recipe: Recipe, budget: u64) -> Readiness {
        self.off_the_reactor(move |store| Arc::clone(store).prepare(recipe, budget))
            .await
            .unwrap_or(Readiness::StreamOnly)
    }

    /// The file `recipe` is being made into, to be read as it is written, or
    /// None when nothing is writing it yet.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn follow(&self, recipe: Recipe) -> Option<Follow> {
        self.off_the_reactor(move |store| store.writing(&recipe))
            .await
            .flatten()
    }

    /// Deletes the finished file for `recipe`, which whoever asked for it now
    /// has. A transfer that is still reading it goes on to its end.
    #[tracing::instrument(level = "trace", skip_all)]
    pub async fn discard(&self, recipe: Recipe) {
        self.off_the_reactor(move |store| store.discard(&recipe))
            .await;
    }

    /// Deletes what nobody asked for in too long, and answers how many files
    /// that was.
    #[tracing::instrument(level = "trace", skip_all)]
    pub fn clear_idle(&self) -> usize {
        self.0.clear_idle()
    }

    async fn off_the_reactor<T, F>(&self, work: F) -> Option<T>
    where
        T: Send + 'static,
        F: FnOnce(&Arc<Store>) -> T + Send + 'static,
    {
        let store = self.0.clone();
        tokio::task::spawn_blocking(move || work(&store)).await.ok()
    }
}

impl Store {
    fn ready(&self, recipe: &Recipe) -> Option<Made> {
        let key = shelf::key(recipe)?;
        let path = shelf::finished(&self.root, &key);
        let tag = shelf::tag(&key, shelf::pass_of(&path)?);
        self.mark_used(&key);
        Some(Made { path, tag })
    }

    fn discard(&self, recipe: &Recipe) {
        if let Some(key) = shelf::key(recipe) {
            shelf::remove(&shelf::finished(&self.root, &key));
            lock(&self.used).remove(&key);
        }
    }

    fn clear_idle(&self) -> usize {
        let idle = self.doomed(0, 0);
        idle.iter().for_each(|path| shelf::remove(path));
        idle.len()
    }

    fn prepare(self: Arc<Self>, recipe: Recipe, budget: u64) -> Readiness {
        let Some(key) = shelf::key(&recipe) else {
            return Readiness::StreamOnly;
        };
        let mut jobs = lock(&self.jobs);
        if let Some(standing) = self.standing(&jobs, &key) {
            return standing;
        }
        let room = std::fs::metadata(&recipe.input).map_or(0, |meta| meta.len());
        if room > shelf::cap(budget) {
            return Readiness::StreamOnly;
        }
        shelf::set_aside(self.doomed(room, budget), &shelf::leaving(&self.root, &key));
        let duration_ms = recipe.duration_ms;
        let pass = None;
        jobs.insert(key.clone(), Job::Running { duration_ms, pass });
        drop(jobs);
        job::start(self, key, recipe);
        Readiness::Preparing {
            progress: None,
            follow: false,
        }
    }

    fn begin_pass(&self, key: &str) -> u64 {
        let pass = self.passes.fetch_add(1, Ordering::Relaxed);
        if let Some(Job::Running { pass: current, .. }) = lock(&self.jobs).get_mut(key) {
            *current = Some(pass);
        }
        pass
    }

    fn standing(&self, jobs: &HashMap<String, Job>, key: &str) -> Option<Readiness> {
        let path = shelf::finished(&self.root, key);
        if let Ok(meta) = std::fs::metadata(&path) {
            self.mark_used(key);
            let bytes = meta.len();
            return Some(Readiness::Ready { path, bytes });
        }
        match jobs.get(key)? {
            Job::Running { duration_ms, pass } => Some(Readiness::Preparing {
                progress: self.progress(key, *duration_ms),
                follow: pass.is_some_and(|pass| shelf::written(&self.root, key, pass).is_file()),
            }),
            Job::Failed(at) => (at.elapsed() < RETRY_AFTER).then_some(Readiness::StreamOnly),
        }
    }

    fn progress(&self, key: &str, duration_ms: Option<u64>) -> Option<f64> {
        let written = crate::hls::progress::read(&shelf::work(&self.root, key))?;
        let total = duration_ms.filter(|ms| *ms > 0)?;
        Some((written.out_time_ms as f64 / total as f64).clamp(0.0, 1.0))
    }

    fn doomed(&self, room: u64, budget: u64) -> Vec<PathBuf> {
        let kept = shelf::kept(&self.root, &lock(&self.used));
        shelf::doomed(kept, room, budget)
    }

    fn mark_used(&self, key: &str) {
        lock(&self.used).insert(key.to_owned(), Instant::now());
    }

    fn finish(&self, key: &str, outcome: Result<(), String>) {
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

fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
