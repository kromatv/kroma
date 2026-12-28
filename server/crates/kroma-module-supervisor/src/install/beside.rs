//! An update of a module that runs. The component that replaces it is compiled
//! while it still answers, and a call made while the two are swapped waits for
//! the new one.

use std::path::Path;

use crate::{Supervisor, MODULE_COMPONENT};

#[cfg(unix)]
impl Supervisor {
    fn answers_now(&self, id: &str) -> bool {
        self.procs.read().unwrap().contains_key(id)
    }

    /// Compiles the component `staged` in a folder of its own, when `id` runs, so
    /// that nothing is left to compile once it is stopped. One that does not
    /// compile is refused here, with the version that runs left alone.
    pub(super) fn compile_beside(&self, staged: &Path, id: &str) -> anyhow::Result<()> {
        if !staged.join(MODULE_COMPONENT).exists() || !self.answers_now(id) {
            return Ok(());
        }
        self.compile_the_next(staged, id)
    }

    /// Stops `id` and, when it ran, keeps its socket open for whoever calls it
    /// before the version that replaces it is up. The caller closes that door.
    pub(super) fn stop_with_its_door_open(&self, id: &str) {
        self.hold_its_door(id);
        self.stop(id);
    }
}

#[cfg(not(unix))]
impl Supervisor {
    pub(super) fn compile_beside(&self, _staged: &Path, _id: &str) -> anyhow::Result<()> {
        Ok(())
    }

    pub(super) fn stop_with_its_door_open(&self, id: &str) {
        self.stop(id);
    }
}
