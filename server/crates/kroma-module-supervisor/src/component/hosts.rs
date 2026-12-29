use std::path::Path;
use std::sync::OnceLock;
use std::time::Instant;

use anyhow::Context;
use kroma_wasm_host::{Compilation, ModuleComponent, Readied, WasmHost};

use super::{COMPILED_COPY, Supervisor};
use crate::manifests::check_interface;
use crate::origin::{read_origin, stamp_of};
use crate::MODULE_COMPONENT;

#[derive(Default)]
pub(crate) struct WasmHosts {
    optimized: OnceLock<WasmHost>,
    quick: OnceLock<WasmHost>,
}

impl WasmHosts {
    fn slot(&self, compilation: Compilation) -> &OnceLock<WasmHost> {
        match compilation {
            Compilation::Optimized => &self.optimized,
            Compilation::Quick => &self.quick,
        }
    }
}

pub(super) struct Compiled {
    pub(super) component: ModuleComponent,
    pub(super) readied: Readied,
    pub(super) compilation: Compilation,
}

struct Recorded {
    key: String,
    compilation: Compilation,
}

fn recorded_in(dir: &Path) -> Option<Recorded> {
    let origin = read_origin(dir)?;
    let untouched = origin.bin.is_some() && origin.bin == stamp_of(&dir.join(MODULE_COMPONENT));
    Some(Recorded {
        key: origin.component_sha256.filter(|_| untouched)?,
        compilation: if origin.dev { Compilation::Quick } else { Compilation::Optimized },
    })
}

impl Supervisor {
    fn wasm_host(&self, compilation: Compilation) -> anyhow::Result<&WasmHost> {
        let slot = self.wasm.slot(compilation);
        if let Some(host) = slot.get() {
            return Ok(host);
        }
        let host = WasmHost::compiling(compilation).context("start the component host")?;
        Ok(slot.get_or_init(|| host))
    }

    /// Whether the next start of `id` finds its component compiled.
    pub(crate) fn is_compiled(&self, id: &str) -> bool {
        let dir = self.installed_dir(id);
        recorded_in(&dir).is_some_and(|recorded| {
            self.wasm_host(recorded.compilation)
                .is_ok_and(|host| host.keeps(&dir.join(COMPILED_COPY), &recorded.key))
        })
    }

    // The machine code alone: it is hashed before it runs, and the component it
    // was compiled from was hashed then and has not been touched since.
    fn compiled_before(&self, dir: &Path) -> Option<Compiled> {
        let Recorded { key, compilation } = recorded_in(dir)?;
        let host = self.wasm_host(compilation).ok()?;
        Some(Compiled {
            component: host.from_copy(&dir.join(COMPILED_COPY), &key)?,
            readied: Readied::FromCache,
            compilation,
        })
    }

    /// Leaves the component in `dir`, which replaces the one `id` runs, compiled
    /// for the start that finds it there.
    pub(crate) fn compile_the_next(&self, dir: &Path, id: &str) -> anyhow::Result<()> {
        let started = Instant::now();
        let next = self.component_in(dir, id)?;
        if next.readied != Readied::FromCache {
            let how = readied_how(next.readied, next.compilation, started);
            self.say(id, &format!("INFO the next version of this module is {how}; this one still answers"));
        }
        Ok(())
    }

    /// The component in `dir`, compiled, with the compiled copy kept beside it.
    pub(super) fn component_in(&self, dir: &Path, id: &str) -> anyhow::Result<Compiled> {
        if let Some(compiled) = self.compiled_before(dir) {
            return Ok(compiled);
        }
        let (wasm, key) = self.verified_component(dir, id)?;
        check_interface(id, &wasm)?;
        let copy = dir.join(COMPILED_COPY);
        let keep = |compilation| -> anyhow::Result<Compiled> {
            let (component, readied) = self
                .wasm_host(compilation)?
                .compile_keeping(&wasm, &copy, &key)?;
            Ok(Compiled {
                component,
                readied,
                compilation,
            })
        };
        if read_origin(dir).is_some_and(|origin| origin.dev) {
            match keep(Compilation::Quick) {
                Ok(compiled) => return Ok(compiled),
                Err(error) => self.say(
                    id,
                    &format!("WARN not compiled quickly ({error:#}); compiled optimised"),
                ),
            }
        }
        keep(Compilation::Optimized).map_err(|error| anyhow::anyhow!("compile '{id}': {error:#}"))
    }
}

pub(super) fn contained(readied: Readied, compilation: Compilation, started: Instant) -> String {
    format!(
        "INFO contained: a WebAssembly component, {}",
        readied_how(readied, compilation, started)
    )
}

fn readied_how(readied: Readied, compilation: Compilation, started: Instant) -> String {
    let how = match (readied, compilation) {
        (Readied::FromCache, _) => "ready from its compiled copy",
        (_, Compilation::Quick) => "compiled quickly for kroma dev",
        (_, Compilation::Optimized) => "compiled",
    };
    format!("{how} in {} ms", started.elapsed().as_millis())
}
