use async_trait::async_trait;
use kroma_module_host::{BlockingFailed, ModuleJob, ServerModule};
use kroma_module_runtime::RemoteHost;
use kroma_module_wire::Api;
#[cfg(feature = "storage")]
use kroma_module_sdk::db::Step;

use crate::{Ctx, Events, Host, Jobs, Module, ModuleHost};

/// `module` as the runtime drives a module.
pub fn adapt<M: Module>(module: M, id: &'static str) -> Box<dyn ServerModule<RemoteHost>> {
    Box::new(Adapter::new(module, id))
}

/// What `module` hands the runtime once its database is migrated: its state,
/// registered on `host`, and its point routes.
#[cfg(target_family = "wasm")]
pub fn wire<M: Module>(module: &M, host: &RemoteHost) -> axum::Router<RemoteHost> {
    let ctx = Ctx::new(host.clone());
    host.register_service(std::sync::Arc::new(module.state(&ctx)));
    module.points().with_state(Host::from(ctx))
}

pub(crate) struct Adapter<M> {
    module: M,
    id: &'static str,
    jobs: Jobs,
    events: Events,
}

impl<M: Module> Adapter<M> {
    pub(crate) fn new(module: M, id: &'static str) -> Self {
        Self {
            jobs: module.jobs(),
            events: module.events(),
            module,
            id,
        }
    }
}

fn run_through_the_module<S>(_host: &S) -> anyhow::Result<()> {
    anyhow::bail!("a module job runs through ServerModule::run_job")
}

#[async_trait]
impl<M: Module, S: ModuleHost + Clone> ServerModule<S> for Adapter<M> {
    fn id(&self) -> &'static str {
        self.id
    }

    #[cfg(feature = "storage")]
    fn migrations(&self) -> &'static str {
        self.module.schema().baseline
    }

    #[cfg(not(feature = "storage"))]
    fn migrations(&self) -> &'static str {
        self.module.migrations()
    }

    #[cfg(feature = "storage")]
    fn steps(&self) -> &'static [Step] {
        self.module.schema().steps
    }

    fn admin_routes(&self, host: &S) -> Option<axum::Router<S>> {
        Some(
            self.module
                .routes()
                .with_state(Host::from(Ctx::new(host.clone()))),
        )
    }

    fn api(&self) -> Option<Api> {
        self.module.routes().api()
    }

    fn reads(&self) -> &'static [&'static str] {
        self.module.reads()
    }

    fn jobs(&self) -> Vec<ModuleJob<S>> {
        self.jobs
            .iter()
            .map(|job| ModuleJob {
                key: job.key,
                category: job.category,
                schedule: job.schedule,
                run: run_through_the_module::<S>,
            })
            .collect()
    }

    async fn run_job(
        &self,
        host: S,
        job: &ModuleJob<S>,
    ) -> Result<anyhow::Result<()>, BlockingFailed> {
        Ok(self.jobs.run(job.key, Ctx::new(host)).await)
    }

    fn events(&self) -> Vec<&'static str> {
        self.events.topics()
    }

    async fn on_event(&self, host: S, topic: String, payload: serde_json::Value) {
        self.events.deliver(Ctx::new(host), &topic, payload).await;
    }

    async fn on_enable(&self, host: S) {
        self.module.on_enable(Ctx::new(host)).await;
    }

    async fn on_disable(&self, host: S) {
        self.module.on_disable(Ctx::new(host)).await;
    }
}

#[cfg(test)]
mod tests;
