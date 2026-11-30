use std::fmt;
use std::marker::PhantomData;

use kroma_module_host::Contribution;
use kroma_module_sdk::http::Loopback;

use super::{Contract, Encoding, Method, Unanswered};

/// One module answering `C`, pinned to where it answers when it was resolved.
/// Every call blocks: call it from [`blocking`](crate::blocking) in async
/// code.
pub struct Peer<C> {
    contribution: Contribution,
    contract: PhantomData<fn() -> C>,
}

impl<C: Contract> Peer<C> {
    pub(super) fn new(contribution: Contribution) -> Self {
        Self {
            contribution,
            contract: PhantomData,
        }
    }

    pub fn module(&self) -> &str {
        &self.contribution.module_id
    }

    pub fn instance(&self) -> Option<&str> {
        self.contribution.instance.as_deref()
    }

    /// Asks `M`, and reads the answer by `M`'s envelope. A `404` is
    /// [`Unanswered::Unserved`].
    pub fn call<M: Method<Contract = C>>(&self, ask: &M::Ask) -> Result<M::Answer, Unanswered> {
        let body = serde_json::to_value(ask).map_err(|e| Unanswered::Unreadable(e.to_string()))?;
        let url = format!(
            "{}/_port/{}/{}",
            self.contribution.base_url,
            C::POINT,
            M::NAME
        );
        let answered = Loopback::new()
            .header(
                "authorization",
                format!("Bearer {}", self.contribution.token),
            )
            .max_time(M::SECONDS)
            .post_json(&url, &body)
            .map_err(|e| Unanswered::Unreachable(format!("{e:#}")))?;
        if answered.status == 404 {
            return Err(Unanswered::Unserved { method: M::NAME });
        }
        <M::Envelope as Encoding<M::Answer>>::read(answered)
    }
}

impl<C> Clone for Peer<C> {
    fn clone(&self) -> Self {
        Self {
            contribution: self.contribution.clone(),
            contract: PhantomData,
        }
    }
}

impl<C> fmt::Debug for Peer<C> {
    fn fmt(&self, f: &mut fmt::Formatter<'_>) -> fmt::Result {
        f.debug_struct("Peer")
            .field("module", &self.contribution.module_id)
            .field("instance", &self.contribution.instance)
            .finish_non_exhaustive()
    }
}
