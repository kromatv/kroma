use std::sync::Arc;

use kroma_module_wire::{LanFailure, PinnedAnswer, PinnedRequest};

use super::{StubHost, Television};

impl StubHost {
    /// List `device` among the televisions listening, and answer each request
    /// a module has it make with `answer`. A device not listed is absent.
    pub fn with_television(
        self,
        device: &str,
        answer: impl Fn(&PinnedRequest) -> Result<PinnedAnswer, LanFailure> + Send + Sync + 'static,
    ) -> Self {
        self.televisions
            .lock()
            .unwrap()
            .push((device.to_string(), Arc::new(answer)));
        self
    }

    pub(super) fn television(&self, device: &str) -> Option<Television> {
        self.televisions
            .lock()
            .unwrap()
            .iter()
            .find(|(listed, _)| listed == device)
            .map(|(_, answer)| Arc::clone(answer))
    }
}
