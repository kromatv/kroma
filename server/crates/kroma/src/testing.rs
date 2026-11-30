//! What a module's tests reach: [`TestApp`], a module served as the host
//! serves it, [`FakeUpstream`], a server it calls answered with no socket, the
//! [`StubHost`] double and its fixtures, the scratch directory, the point
//! helpers, [`ctx`], the [`Ctx`] a handler, a job or a hook is called with, and
//! [`with_state`], the module's state on it. `User::fixture()` is the account a
//! test signs in.

use std::sync::Arc;

pub use kroma_module_host::testing::*;
pub use kroma_module_sdk::testing::*;
pub use points::{conformance, Conformance, Fake, Report};

use crate::{Ctx, Module};

mod app;
mod points;
mod response;
mod user;

pub use app::TestApp;
pub use response::TestResponse;

#[used]
static LINKED_TEST_HOOK: fn() =
    kroma_module_sdk::testing::hook::hold_this_test_binary_to_its_module;

/// A [`Ctx`] over `host`. A test that takes one runs held to its module as the
/// host would hold it: a call for a purpose `module.json` does not declare
/// panics, and built as a component it reaches the host's database.
pub fn ctx(host: StubHost) -> Ctx {
    Ctx::new(host)
}

/// `host` holding the state `module` builds over it, as the running host holds
/// it from the start, for a test of what reads [`Ctx::state`].
pub fn with_state(module: &impl Module, host: StubHost) -> StubHost {
    let state = module.state(&Ctx::new(host.clone()));
    host.with_service(Arc::new(state))
}
