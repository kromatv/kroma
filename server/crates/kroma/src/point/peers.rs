use std::marker::PhantomData;

use kroma_module_host::Contribution;

use super::{Contract, Hosted, Peer, Unanswered};

/// The modules answering `C` right now, as the host resolves them.
pub struct Peers<C>(PhantomData<fn() -> C>);

impl<C: Contract> Peers<C> {
    /// The first module answering `C`.
    pub fn one(host: &(impl Hosted + ?Sized)) -> Result<Peer<C>, Unanswered> {
        Self::first(host, |_| true)
    }

    /// The contribution to `C` under `id`.
    pub fn named(host: &(impl Hosted + ?Sized), id: &str) -> Result<Peer<C>, Unanswered> {
        Self::first(host, |found| found.instance.as_deref() == Some(id))
    }

    /// `C` as `module` answers it.
    pub fn module(host: &(impl Hosted + ?Sized), module: &str) -> Result<Peer<C>, Unanswered> {
        Self::first(host, |found| found.module_id == module)
    }

    /// Every contribution to `C`, in the host's order.
    pub fn all(host: &(impl Hosted + ?Sized)) -> Vec<Peer<C>> {
        let found = host.host().contributions(C::POINT);
        found.into_iter().map(Peer::new).collect()
    }

    fn first(
        host: &(impl Hosted + ?Sized),
        wanted: impl Fn(&Contribution) -> bool,
    ) -> Result<Peer<C>, Unanswered> {
        let found = host.host().contributions(C::POINT).into_iter().find(wanted);
        found
            .map(Peer::new)
            .ok_or(Unanswered::Absent { point: C::POINT })
    }
}
