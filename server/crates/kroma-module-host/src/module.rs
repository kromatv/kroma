//! The backend contract a module crate implements to own its server-side
//! vertical, and the scheduled jobs it contributes.

use super::{BlockingFailed, HostCtx};

use async_trait::async_trait;

/// One scheduled job a module contributes to the core JobManager. Its `run` pass
/// executes inside the module, which serves the `/_job/run/{key}` endpoint the
/// core scheduler calls.
pub struct ModuleJob<S> {
    // `key` is dotted (`"acquisition.import"`): the database key, the URL segment and the i18n
    // base. `category` is `maintenance`, `library`, `recommendations`, `pipeline` or
    // `acquisition`. `schedule` is cron, `None` for manual only.
    pub key: &'static str,
    pub category: &'static str,
    pub schedule: Option<&'static str>,
    pub run: fn(&S) -> anyhow::Result<()>,
}

impl<S: Send + 'static> ModuleJob<S> {
    /// Run [`run`](Self::run) against `host` off the async runtime, the way the
    /// runtime runs a job whose module does not answer
    /// [`ServerModule::run_job`] itself.
    pub async fn run_with(&self, host: S) -> Result<anyhow::Result<()>, BlockingFailed> {
        let run = self.run;
        crate::run_blocking(move || run(&host)).await
    }
}

/// The backend contract a module crate implements to own its server-side
/// vertical. Generic over the host state `S` so the crate depends only on this
/// seam, never on the app; the binary instantiates it at `S = SharedState`.
#[async_trait]
pub trait ServerModule<S>: Send + Sync
where
    S: HostCtx + Clone + Send + Sync + 'static,
{
    // Matches its `module.json` and frontend package.
    fn id(&self) -> &'static str;

    // The baseline of the module's own database: what a new file is created
    // with, and what a file from before `steps()` is brought up to.
    fn migrations(&self) -> &'static str {
        ""
    }

    // Every change to the module's database since `migrations()`, oldest first,
    // each applied once. A step that has shipped is never edited.
    #[cfg(feature = "storage")]
    fn steps(&self) -> &'static [kroma_sqlite::Step] {
        &[]
    }

    // Routes served under `/api/admin`. Mounted behind the module's enabled-gate
    // by the host, so they 404 while it is disabled.
    fn admin_routes(&self, _host: &S) -> Option<axum::Router<S>> {
        None
    }

    /// The routes this module declares with route attributes, for its
    /// generated client.
    fn api(&self) -> Option<kroma_module_wire::Api> {
        None
    }

    /// The paths of the `GET` routes a second instance answers while the
    /// module's one instance is busy.
    fn reads(&self) -> &'static [&'static str] {
        &[]
    }

    fn jobs(&self) -> Vec<ModuleJob<S>> {
        Vec::new()
    }

    // One of `jobs()`, when the scheduler runs it. A module whose jobs are not
    // plain functions of the host answers here by `job.key`.
    async fn run_job(
        &self,
        host: S,
        job: &ModuleJob<S>,
    ) -> Result<anyhow::Result<()>, BlockingFailed> {
        job.run_with(host).await
    }

    // The topics this module wants, as they appear in an event's `type`. One by one: the bus
    // carries playback progress, and each delivery is an HTTP call.
    fn events(&self) -> Vec<&'static str> {
        Vec::new()
    }

    // `payload` is the whole event, its `type` included. Best effort and in no order: a module
    // that was restarting missed it, so what must not be missed belongs in a job.
    async fn on_event(&self, _host: S, _topic: String, _payload: serde_json::Value) {}

    // Also called at boot for a module already enabled. Awaited, so a slow start ends before a
    // disable that follows.
    async fn on_enable(&self, _host: S) {}

    // Called when the module is disabled at runtime AND at boot for a disabled
    // module, so nothing is left running. Awaited.
    async fn on_disable(&self, _host: S) {}
}

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::*;

    use crate::testing;

    #[test]
    fn a_module_that_declares_nothing_gets_empty_defaults() {
        struct Bare;
        #[async_trait]
        impl ServerModule<Arc<testing::StubHost>> for Bare {
            fn id(&self) -> &'static str {
                "tv.kroma.bare"
            }
        }
        assert_eq!(Bare.id(), "tv.kroma.bare");
        assert_eq!(Bare.migrations(), "");
        #[cfg(feature = "storage")]
        assert!(Bare.steps().is_empty());
        assert!(Bare
            .admin_routes(&Arc::new(testing::StubHost::new()))
            .is_none());
        assert!(Bare.api().is_none());
        assert!(Bare.jobs().is_empty());
        assert!(Bare.events().is_empty());

        let rt = tokio::runtime::Builder::new_current_thread()
            .build()
            .unwrap();
        rt.block_on(async {
            let host = Arc::new(testing::StubHost::new());
            Bare.on_enable(host.clone()).await;
            Bare.on_event(host.clone(), "library.scan".into(), serde_json::json!({}))
                .await;
            Bare.on_disable(host).await;
        });
    }

    struct Scheduled;

    #[async_trait]
    impl ServerModule<Arc<testing::StubHost>> for Scheduled {
        fn id(&self) -> &'static str {
            "tv.kroma.scheduled"
        }
    }

    fn prune(_host: &Arc<testing::StubHost>) -> anyhow::Result<()> {
        anyhow::bail!("pruned nothing")
    }

    #[tokio::test]
    async fn a_module_that_does_not_run_its_jobs_itself_runs_each_job_s_function() {
        let job = ModuleJob {
            key: "scheduled.prune",
            category: "maintenance",
            schedule: None,
            run: prune,
        };

        let ran = Scheduled
            .run_job(Arc::new(testing::StubHost::new()), &job)
            .await
            .unwrap();

        assert_eq!(ran.unwrap_err().to_string(), "pruned nothing");
    }
}
