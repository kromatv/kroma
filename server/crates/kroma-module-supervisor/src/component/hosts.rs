use std::sync::OnceLock;
use std::time::Instant;

use anyhow::Context;
use kroma_wasm_host::{Compilation, ModuleComponent, Readied, WasmHost};

use super::{COMPILED_COPY, Supervisor};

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

impl Supervisor {
    fn wasm_host(&self, compilation: Compilation) -> anyhow::Result<&WasmHost> {
        let slot = self.wasm.slot(compilation);
        if let Some(host) = slot.get() {
            return Ok(host);
        }
        let host = WasmHost::compiling(compilation).context("start the component host")?;
        Ok(slot.get_or_init(|| host))
    }

    pub(super) fn compiled(&self, id: &str, wasm: &[u8], key: &str) -> anyhow::Result<Compiled> {
        let copy = self.installed_dir(id).join(COMPILED_COPY);
        let keep = |compilation| -> anyhow::Result<Compiled> {
            let (component, readied) = self
                .wasm_host(compilation)?
                .compile_keeping(wasm, &copy, key)?;
            Ok(Compiled {
                component,
                readied,
                compilation,
            })
        };
        if self.origin(id).dev {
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
    let how = match (readied, compilation) {
        (Readied::FromCache, _) => "ready from its compiled copy",
        (_, Compilation::Quick) => "compiled quickly for kroma dev",
        (_, Compilation::Optimized) => "compiled",
    };
    format!(
        "INFO contained: a WebAssembly component, {how} in {} ms",
        started.elapsed().as_millis()
    )
}
