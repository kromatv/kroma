use std::future::Future;
use std::sync::Arc;

use crate::{BoxFuture, Ctx, Result};

const MAINTENANCE: &str = "maintenance";

type Run = Arc<dyn Fn(Ctx) -> BoxFuture<Result> + Send + Sync>;

/// What a job runs: an `async fn(Ctx) -> Result`, or a closure of that shape.
pub trait JobFn: Fn(Ctx) -> <Self as JobFn>::Future + Send + Sync + 'static {
    type Future: Future<Output = Result> + Send + 'static;
}

impl<F, Fut> JobFn for F
where
    F: Fn(Ctx) -> Fut + Send + Sync + 'static,
    Fut: Future<Output = Result> + Send + 'static,
{
    type Future = Fut;
}

#[derive(Clone)]
pub(crate) struct Job {
    pub(crate) key: &'static str,
    pub(crate) category: &'static str,
    pub(crate) schedule: Option<&'static str>,
    run: Run,
}

/// The jobs a module contributes to the core's scheduler. Each runs inside the
/// module when the scheduler calls it: on its schedule, which an admin can
/// override, or by hand from Admin.
#[derive(Clone)]
pub struct Jobs {
    category: &'static str,
    jobs: Vec<Job>,
}

impl Default for Jobs {
    fn default() -> Self {
        Self {
            category: MAINTENANCE,
            jobs: Vec::new(),
        }
    }
}

impl Jobs {
    pub fn new() -> Self {
        Self::default()
    }

    /// Files the jobs added after this under `category`: `maintenance` (the
    /// default), `library`, `recommendations`, `pipeline` or `acquisition`.
    pub fn category(self, category: &'static str) -> Self {
        Self { category, ..self }
    }

    /// A job the scheduler runs on the cron `schedule`. `key` is dotted
    /// (`notes.prune`) and names it everywhere: its row in Admin, its URL and
    /// the base of its messages.
    pub fn cron(self, key: &'static str, schedule: &'static str, run: impl JobFn) -> Self {
        self.add(key, Some(schedule), run)
    }

    /// A job that runs only when someone starts it.
    pub fn manual(self, key: &'static str, run: impl JobFn) -> Self {
        self.add(key, None, run)
    }

    fn add(mut self, key: &'static str, schedule: Option<&'static str>, run: impl JobFn) -> Self {
        self.jobs.push(Job {
            key,
            category: self.category,
            schedule,
            run: Arc::new(move |ctx| Box::pin(run(ctx))),
        });
        self
    }

    pub(crate) fn iter(&self) -> impl Iterator<Item = &Job> {
        self.jobs.iter()
    }

    pub(crate) async fn run(&self, key: &str, ctx: Ctx) -> anyhow::Result<()> {
        let Some(job) = self.jobs.iter().find(|job| job.key == key) else {
            let known: Vec<&str> = self.jobs.iter().map(|job| job.key).collect();
            anyhow::bail!("this module has no job {key}, only {known:?}");
        };
        (job.run)(ctx).await.map_err(crate::Error::into_anyhow)
    }
}
