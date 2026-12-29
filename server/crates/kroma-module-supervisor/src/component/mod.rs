//! A module, which ships as a WebAssembly component: it runs inside the server, is
//! reached on a socket of its own, and everything it asks of the outside is ruled
//! here on its behalf.

mod answer;
mod calls;
mod database;
mod files;
mod hosts;
mod lan;
mod media;
mod memory;
mod notices;
mod outside;
mod pool;
mod programs;
mod roots;
mod sockets;
mod start;
mod startup;

pub(crate) use calls::Calls;
pub(crate) use hosts::WasmHosts;
pub use memory::ModuleMemory;
pub(crate) use pool::{Lifetimes, Pool};
pub use roots::{FolderRoots, Folders};

use std::path::Path;
use std::sync::PoisonError;
use std::time::{Duration, Instant};

use kroma_module_manifest::ModuleManifest;
use kroma_wasm_host::Readied;

use super::core_ceiling::{leaves_the_address_alone, within_third_party_ceiling};
use super::{Endpoint, MODULE_COMPONENT, Supervisor};
use start::{Start, Subject};

const COMPILED_COPY: &str = "module.cwasm";

impl Supervisor {
    /// How long a worker instance with nothing left running outlives its last
    /// call, for the modules started after this. A minute unless set.
    pub fn keep_idle_workers_for(&self, lifetime: Duration) {
        self.lifetimes
            .write()
            .unwrap_or_else(PoisonError::into_inner)
            .worker = lifetime;
    }

    /// How long the primary instance of a module that runs more than one waits,
    /// with nothing left running, before it is dropped to give back the memory it
    /// grew to, and how much it must hold for that, for the modules started after
    /// this. Ten minutes and 64 MiB unless set. The next call starts another.
    pub fn keep_idle_primaries_for(&self, lifetime: Duration, from_bytes: usize) {
        let mut lifetimes = self
            .lifetimes
            .write()
            .unwrap_or_else(PoisonError::into_inner);
        lifetimes.primary = lifetime;
        lifetimes.primary_from_bytes = from_bytes;
    }

    fn lifetimes(&self) -> Lifetimes {
        *self
            .lifetimes
            .read()
            .unwrap_or_else(PoisonError::into_inner)
    }

    fn subject_to_start<'a>(&self, id: &'a str) -> anyhow::Result<Subject<'a>> {
        let manifest: ModuleManifest = self
            .manifest_on_disk(id)
            .ok_or_else(|| anyhow::anyhow!("'{id}' has no readable manifest"))?;
        let origin = self.origin(id);
        if !origin.official {
            within_third_party_ceiling(id, &manifest)?;
        }
        if !origin.official && !origin.dev {
            leaves_the_address_alone(id, &manifest)?;
        }
        Ok(Subject {
            id,
            manifest,
            first_party: origin.official,
        })
    }

    /// Serve an installed component on the module's socket.
    pub(crate) fn spawn_component(&self, id: &str) -> anyhow::Result<Endpoint> {
        let wiring = self
            .gateway
            .get()
            .ok_or_else(|| anyhow::anyhow!("'{id}' is a component, and no gateway is running"))?;
        let started = Instant::now();
        let compiled = self.component_of(id)?;
        let start = Start::prepared(self, wiring, self.subject_to_start(id)?)?;
        let served = start.serve(compiled.component)?;
        let endpoint = served.endpoint.clone();
        self.keep_running(id, served)?;
        self.say(
            id,
            &hosts::contained(compiled.readied, compiled.compilation, started),
        );
        Ok(endpoint)
    }

    /// The schema version the component `staged` in a folder of its own brings
    /// the module's database to, `None` when it declares none.
    pub(crate) fn store_version(&self, staged: Staged<'_>) -> anyhow::Result<Option<u32>> {
        let Some(wiring) = self.gateway.get() else {
            return Ok(None);
        };
        if !staged.dir.join(MODULE_COMPONENT).exists() {
            return Ok(None);
        }
        let id = staged.manifest.id.as_str();
        let compiled = self.component_in(staged.dir, id)?;
        let subject = Subject {
            id,
            manifest: staged.manifest.clone(),
            first_party: staged.first_party,
        };
        Start::prepared(self, wiring, subject)?.store_version(compiled.component)
    }

    fn component_of(&self, id: &str) -> anyhow::Result<hosts::Compiled> {
        let compiled = self.component_in(&self.installed_dir(id), id)?;
        if compiled.readied == Readied::CopyRefused {
            self.say(
                id,
                "WARN the compiled copy of this component is not the one recorded beside it; compiled again",
            );
        }
        Ok(compiled)
    }
}

/// A bundle unpacked beside the installed modules, before it replaces one.
#[derive(Clone, Copy)]
pub(crate) struct Staged<'a> {
    pub(crate) dir: &'a Path,
    pub(crate) manifest: &'a ModuleManifest,
    pub(crate) first_party: bool,
}
