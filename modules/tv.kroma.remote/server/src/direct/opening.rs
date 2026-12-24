//! The port the router holds open for this machine, and when to ask for it
//! again.

use std::time::{Duration, Instant};

use super::router::{Mapping, Router};
use super::soap::{Failure, PERMANENT_LEASES_ONLY};

const LEASE_SECS: u32 = 3600;

/// The port an authority checks an address on.
pub(super) const CHECKED_PORT: u16 = 443;

pub(super) struct Held {
    pub(super) router: Router,
    pub(super) outside: u16,
    pub(super) inside: u16,
    pub(super) renewed: Instant,
}

#[derive(Default)]
pub(super) struct Opening {
    pub(super) router: Option<Router>,
    pub(super) held: Option<Held>,
    pub(super) looking_since: Option<Instant>,
    pub(super) https_awaited_since: Option<Instant>,
    pub(super) searched: Option<Instant>,
    pub(super) next_try: Option<Instant>,
}

impl Opening {
    pub(super) fn settled(&self, port: u16, renew: Duration) -> bool {
        let waiting = self.next_try.is_some_and(|at| Instant::now() < at);
        let fresh = |held: &Held| held.inside == port && held.renewed.elapsed() < renew;
        waiting || self.held.as_ref().is_some_and(fresh)
    }

    pub(super) fn leads_elsewhere(&self, port: u16) -> bool {
        self.held.as_ref().is_some_and(|held| held.inside != port)
    }

    pub(super) fn hold(&mut self, held: Held) {
        let outside = held.outside;
        let before = self.held.replace(held);
        if let Some(before) = before.filter(|before| before.outside != outside) {
            let _ = before.router.close(before.outside);
        }
    }

    pub(super) fn release(&mut self) {
        if let Some(held) = self.held.take() {
            let _ = held.router.close(held.outside);
        }
        self.looking_since = None;
        self.next_try = None;
    }
}

pub(super) fn map(router: &Router, inside: u16, client: &str) -> Result<u16, Failure> {
    let mapping = |outside| Mapping {
        outside,
        inside,
        client,
        lease: LEASE_SECS,
    };
    match lease(router, mapping(CHECKED_PORT)) {
        Err(Failure::Refused { .. }) if inside != CHECKED_PORT => {
            lease(router, mapping(inside)).map(|()| inside)
        }
        opened => opened.map(|()| CHECKED_PORT),
    }
}

fn lease(router: &Router, mapping: Mapping<'_>) -> Result<(), Failure> {
    match router.open(mapping) {
        Err(Failure::Refused {
            code: PERMANENT_LEASES_ONLY,
            ..
        }) => router.open(Mapping {
            lease: 0,
            ..mapping
        }),
        opened => opened,
    }
}
