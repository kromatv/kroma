use std::sync::Arc;

use kroma_wasm_host::ModuleComponent;
use tokio::net::UnixListener;

use super::Start;
use crate::component::calls::Calls;
use crate::component::pool::tick_forever;
use crate::gateway::Running;
use crate::lifecycle::Proc;

impl Start<'_> {
    pub(in crate::component) fn serve(&self, component: ModuleComponent) -> anyhow::Result<Proc> {
        let runtime = &self.wiring.runtime;
        let _entered = runtime.enter();
        let (gateway, gateway_task) = self.gateway()?;
        let (endpoint, listener) = self.supervisor.socket_for(self.id)?;
        let taking = UnixListener::from_std(listener.try_clone()?)?;
        self.adopt_tables();
        let folders = self.folders()?;
        let pool = Arc::new(self.pool(component, gateway, folders.roots));
        let tasks = vec![
            gateway_task,
            runtime.spawn(tick_forever(pool.clone())).abort_handle(),
        ];
        Ok(Proc {
            endpoint,
            media: folders.media,
            downloads: folders.downloads,
            listener,
            calls: Calls::taken_on(taking, runtime, pool.clone()),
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
