use kroma_module_host::HostCtx;

use crate::Ctx;

/// Whatever reaches the host: a [`Ctx`], a `&dyn HostCtx`, or any host.
pub trait Hosted {
    fn host(&self) -> &dyn HostCtx;
}

impl Hosted for Ctx {
    fn host(&self) -> &dyn HostCtx {
        &**self
    }
}

impl Hosted for dyn HostCtx {
    fn host(&self) -> &dyn HostCtx {
        self
    }
}

impl<T: HostCtx> Hosted for T {
    fn host(&self) -> &dyn HostCtx {
        self
    }
}
