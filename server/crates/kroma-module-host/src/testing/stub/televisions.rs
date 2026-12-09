use std::sync::Arc;

use kroma_module_wire::{LanFailure, PinnedAnswer, PinnedRequest};

use super::{Listed, StubHost, Television};

impl StubHost {
    /// List `device` among the televisions listening, signed in to no account
    /// in particular, and answer each request a module has it make with
    /// `answer`. A device not listed is absent.
    pub fn with_television(
        self,
        device: &str,
        answer: impl Fn(&PinnedRequest) -> Result<PinnedAnswer, LanFailure> + Send + Sync + 'static,
    ) -> Self {
        self.with_television_of("", device, answer)
    }

    /// [`StubHost::with_television`], for a television `account` signs in.
    pub fn with_television_of(
        self,
        account: &str,
        device: &str,
        answer: impl Fn(&PinnedRequest) -> Result<PinnedAnswer, LanFailure> + Send + Sync + 'static,
    ) -> Self {
        self.televisions.lock().unwrap().push(Listed {
            device: device.to_string(),
            account: account.to_string(),
            answer: Arc::new(answer),
        });
        self
    }

    pub(super) fn listed(&self, kept: impl Fn(&str) -> bool) -> Vec<String> {
        self.televisions
            .lock()
            .unwrap()
            .iter()
            .filter(|listed| kept(&listed.account))
            .map(|listed| listed.device.clone())
            .collect()
    }

    pub(super) fn television(&self, device: &str) -> Option<Television> {
        self.televisions
            .lock()
            .unwrap()
            .iter()
            .find(|listed| listed.device == device)
            .map(|listed| Arc::clone(&listed.answer))
    }
}
