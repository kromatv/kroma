use std::sync::PoisonError;

use serde::Serialize;

use crate::Supervisor;

/// The WebAssembly memory one running module's instances hold.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ModuleMemory {
    pub id: String,
    /// The instances waiting for a call: one answering a call right now is not counted.
    pub instances: usize,
    /// What their linear memories grew to. An instance gives none of it back while it lives.
    pub bytes: usize,
}

impl Supervisor {
    /// The memory each running module's instances hold, the largest first.
    pub fn memory(&self) -> Vec<ModuleMemory> {
        let procs = self.procs.read().unwrap_or_else(PoisonError::into_inner);
        let mut held: Vec<ModuleMemory> = procs
            .iter()
            .map(|(id, proc)| {
                let (instances, bytes) = proc.component.held();
                ModuleMemory {
                    id: id.clone(),
                    instances,
                    bytes,
                }
            })
            .collect();
        held.sort_by(|a, b| b.bytes.cmp(&a.bytes).then_with(|| a.id.cmp(&b.id)));
        held
    }
}
