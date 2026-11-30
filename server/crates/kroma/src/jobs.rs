use std::future::Future;
use std::sync::Arc;

use crate::{BoxFuture, Ctx, Result};

const MAINTENANCE: &str = "maintenance";

type Run = Arc<dyn Fn(Ctx) -> BoxFuture<Result> + Send + Sync>;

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
    pub fn category(mut self, category: &'static str) -> Self {
        self.category = category;
        self
    }

    /// A job the scheduler runs on the cron `schedule`. `key` is dotted
    /// (`notes.prune`) and names it everywhere: its row in Admin, its URL and
    /// the base of its messages.
    pub fn cron<F, Fut>(self, key: &'static str, schedule: &'static str, run: F) -> Self
    where
        F: Fn(Ctx) -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result> + Send + 'static,
    {
        self.add(key, Some(schedule), run)
    }

    /// A job that runs only when someone starts it.
    pub fn manual<F, Fut>(self, key: &'static str, run: F) -> Self
    where
        F: Fn(Ctx) -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result> + Send + 'static,
    {
        self.add(key, None, run)
    }

    fn add<F, Fut>(mut self, key: &'static str, schedule: Option<&'static str>, run: F) -> Self
    where
        F: Fn(Ctx) -> Fut + Send + Sync + 'static,
        Fut: Future<Output = Result> + Send + 'static,
    {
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
            anyhow::bail!("this module has no job {key}");
        };
        (job.run)(ctx).await.map_err(crate::Error::into_anyhow)
    }
}
