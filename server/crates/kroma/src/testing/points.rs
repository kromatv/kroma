mod conformance;
mod probe;
mod report;

use std::future::ready;
use std::sync::Arc;

use kroma_module_host::test_serve;
use kroma_module_host::testing::StubHost;

pub use conformance::{Conformance, conformance};
pub use report::Report;

use crate::point::{Contract, Method, Routes};
use crate::{Host, Result};

/// A provider of `C` a test stands up in place of a module: each method it is
/// given an answer for is served, every other one answers `404`.
pub struct Fake<C> {
    routes: Routes<C>,
    instance: Option<String>,
}

impl<C: Contract> Default for Fake<C> {
    fn default() -> Self {
        Self::new()
    }
}

impl<C: Contract> Fake<C> {
    pub fn new() -> Self {
        Self {
            routes: Routes::new(),
            instance: None,
        }
    }

    /// Contributes `C` under `id`, for a point each contribution names.
    pub fn named(self, id: &str) -> Self {
        Self {
            instance: Some(id.to_owned()),
            ..self
        }
    }

    pub fn answers<M: Method<Contract = C>>(
        self,
        answer: impl Fn(M::Ask) -> Result<M::Answer> + Send + Sync + 'static,
    ) -> Self {
        let answer = Arc::new(answer);
        let routes = self
            .routes
            .answer::<M, _, _>(move |_ctx, ask| ready(answer(ask)));
        Self {
            routes,
            instance: self.instance,
        }
    }

    /// Serves the fake on a localhost port and returns `host` answering `C`
    /// with it.
    pub async fn serve(self, host: StubHost) -> StubHost {
        let state: Host = Arc::new(host.clone());
        let resolve = test_serve::serve(self.routes.into_router(), state).await;
        let (base, token) = resolve().expect("a served fake resolves");
        host.with_point(C::POINT, self.instance.as_deref(), &base, &token)
    }
}
