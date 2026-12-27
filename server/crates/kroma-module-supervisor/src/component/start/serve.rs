use std::path::Path;
use std::sync::Arc;

use kroma_wasm_host::ModuleComponent;
use tokio::net::UnixListener;
use tokio::runtime::Handle;
use tokio::task::AbortHandle;

use super::Start;
use crate::component::answer::answer;
use crate::component::pool::{tick_forever, Pool};
use crate::gateway::Running;
use crate::lifecycle::Proc;

impl Start<'_> {
    pub(in crate::component) fn serve(&self, component: ModuleComponent) -> anyhow::Result<Proc> {
        let runtime = &self.wiring.runtime;
        let _entered = runtime.enter();
        let (gateway, gateway_task) = self.gateway()?;
        let endpoint = self.supervisor.assign_endpoint(self.id)?;
        let listener = listen_on(&endpoint.socket)?;
        self.adopt_tables();
        let folders = self.folders()?;
        let pool = Arc::new(self.pool(component, gateway, folders.roots));
        let tasks = vec![
            gateway_task,
            answer_on(runtime, listener, pool.clone()),
            runtime.spawn(tick_forever(pool.clone())).abort_handle(),
        ];
        Ok(Proc {
            endpoint,
            media: folders.media,
            downloads: folders.downloads,
            component: pool,
            _gateway: Running { tasks },
        })
    }

    /// The schema version `component` brings the module's own database to, asked
    /// without serving it.
    pub(in crate::component) fn store_version(
        &self,
        component: ModuleComponent,
    ) -> anyhow::Result<Option<u32>> {
        let _entered = self.wiring.runtime.enter();
        let (gateway, gateway_task) = self.gateway()?;
        let _gateway = Running {
            tasks: vec![gateway_task],
        };
        let folders = self.folders()?;
        let pool = self.pool(component, gateway, folders.roots);
        pool.store_version().map_err(anyhow::Error::msg)
    }
}

fn listen_on(socket: &Path) -> std::io::Result<UnixListener> {
    let listener = std::os::unix::net::UnixListener::bind(socket)?;
    listener.set_nonblocking(true)?;
    UnixListener::from_std(listener)
}

fn answer_on(runtime: &Handle, listener: UnixListener, pool: Arc<Pool>) -> AbortHandle {
    let app = axum::Router::new().fallback(answer).with_state(pool);
    let serving = runtime.spawn(async move {
        let _ = axum::serve(listener, app).await;
    });
    serving.abort_handle()
}
