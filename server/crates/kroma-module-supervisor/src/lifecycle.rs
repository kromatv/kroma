//! A module's lifecycle: starting its component, stopping it, and refusing a
//! native build left from before every module was a component.

use std::collections::HashMap;
use std::sync::atomic::Ordering;
use std::sync::{Arc, Mutex, PoisonError};

use super::{check_manifest_schema, Endpoint, Supervisor, MODULE_COMPONENT, NATIVE_BINARY};

/// One lock per module, held while it starts or stops, so the two never overlap
/// and a module is never started twice.
#[derive(Default)]
pub(crate) struct Turns(Mutex<HashMap<String, Arc<Mutex<()>>>>);

impl Turns {
    fn of(&self, id: &str) -> Arc<Mutex<()>> {
        let mut turns = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        turns.entry(id.to_string()).or_default().clone()
    }
}

pub(crate) struct Proc {
    pub(crate) endpoint: Endpoint,
    #[cfg(unix)]
    pub(crate) media: Option<Vec<std::path::PathBuf>>,
    #[cfg(unix)]
    pub(crate) downloads: Option<Vec<std::path::PathBuf>>,
    #[cfg(unix)]
    pub(crate) listener: std::os::unix::net::UnixListener,
    #[cfg(unix)]
    pub(crate) calls: super::component::Calls,
    #[cfg(unix)]
    pub(crate) component: std::sync::Arc<super::component::Pool>,
    #[cfg(unix)]
    pub(crate) _gateway: super::gateway::Running,
}

impl Proc {
    fn shut_down(self) {
        #[cfg(unix)]
        self.component.shut_down(self.calls);
    }
}

pub(crate) fn native_build(id: &str) -> anyhow::Error {
    anyhow::anyhow!("'{id}' is a native build, and this server runs only WebAssembly components")
}

impl Supervisor {
    /// Whether `id` is installed as a native binary with no component beside it.
    /// Such a module never starts: its update from a registry is a component.
    pub fn is_native_build(&self, id: &str) -> bool {
        let dir = self.installed_dir(id);
        dir.join(NATIVE_BINARY).exists() && !dir.join(MODULE_COMPONENT).exists()
    }

    /// Start a module's component on its socket under the run directory. A no-op
    /// if it already runs, an error if the module ships no component.
    pub fn spawn(&self, id: &str) -> anyhow::Result<Endpoint> {
        let turn = self.turns.of(id);
        let _turn = turn.lock().unwrap_or_else(PoisonError::into_inner);
        if let Some(p) = self.procs.read().unwrap().get(id) {
            return Ok(p.endpoint.clone());
        }
        self.shipped.forget(id);
        if self.is_native_build(id) {
            return Err(native_build(id));
        }
        let component = self.installed_dir(id).join(MODULE_COMPONENT);
        if !component.exists() {
            anyhow::bail!(
                "'{id}' ships no component: {} is missing",
                component.display()
            );
        }
        #[cfg(unix)]
        {
            self.spawn_component(id)
        }
        #[cfg(not(unix))]
        {
            anyhow::bail!("'{id}' is a WebAssembly component, which this server runs only on Unix")
        }
    }

    /// Stop a module, letting its component run its own shutdown first. A no-op
    /// if it is not running; one still starting is stopped once it is up.
    /// Blocking: call it off the async runtime.
    pub fn stop(&self, id: &str) {
        let turn = self.turns.of(id);
        let _turn = turn.lock().unwrap_or_else(PoisonError::into_inner);
        let Some(p) = self.procs.write().unwrap().remove(id) else {
            return;
        };
        self.say(id, "INFO stopping the module");
        p.shut_down();
        self.say(id, "INFO module stopped");
        tracing::info!(module = %id, "stopped module");
    }

    /// Stop every running module, side by side, and start none from now on.
    /// Blocking: call it off the async runtime.
    pub fn stop_all(&self) {
        self.closing.store(true, Ordering::Release);
        let procs: Vec<(String, Proc)> = self.procs.write().unwrap().drain().collect();
        std::thread::scope(|threads| {
            for (id, p) in procs {
                threads.spawn(move || {
                    p.shut_down();
                    tracing::info!(module = %id, "stopped module");
                });
            }
        });
    }

    /// Whether [`Self::stop_all`] was called, after which no module starts.
    pub fn is_closing(&self) -> bool {
        self.closing.load(Ordering::Acquire)
    }

    // `closing` is read under the lock `stop_all` empties the map with, so a module that comes up
    // meanwhile is either in the map it empties or stopped here.
    #[cfg(unix)]
    pub(crate) fn keep_running(&self, id: &str, started: Proc) -> anyhow::Result<()> {
        let mut procs = self.procs.write().unwrap();
        if self.is_closing() {
            drop(procs);
            started.shut_down();
            anyhow::bail!("the server is stopping");
        }
        procs.insert(id.to_string(), started);
        Ok(())
    }

    /// Start one installed module, applying the same gates as boot: a stray
    /// `.kmod` for a built-in id never starts (it would duplicate the in-core
    /// module), a native build never starts, its `engines` are enforced, and a
    /// library module (no component) is a successful no-op. This is what the
    /// admin enable toggle drives, so enabling a module brings it up without a
    /// restart.
    pub fn start_installed(&self, id: &str) -> anyhow::Result<()> {
        let manifest = self
            .installed_manifests()
            .into_iter()
            .find(|m| m.id == id)
            .ok_or_else(|| anyhow::anyhow!("'{id}' is not installed"))?;
        if self.is_native_build(id) {
            return Err(native_build(id));
        }
        check_manifest_schema(id, &manifest)?;
        self.engines_satisfied(id, &manifest)?;
        self.refusals.forget(id);
        if !self.has_component(id) {
            return Ok(());
        }
        self.spawn(id)?;
        Ok(())
    }
}
