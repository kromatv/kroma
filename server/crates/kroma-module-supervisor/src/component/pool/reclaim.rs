use std::sync::atomic::Ordering;
use std::sync::PoisonError;
use std::time::{Duration, Instant};

use kroma_module_wire::Role;

use super::{Parked, Pool};

/// How long an instance with nothing left running outlives its last call before
/// it is dropped to give its memory back.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub(crate) struct Lifetimes {
    pub(crate) worker: Duration,
    pub(crate) primary: Duration,
    pub(crate) primary_from_bytes: usize,
}

impl Lifetimes {
    pub(crate) const DEFAULT: Self = Self {
        worker: Duration::from_secs(60),
        primary: Duration::from_secs(10 * 60),
        primary_from_bytes: 64 * 1024 * 1024,
    };

    fn retires_primary(self, idle: Idle, instances: u32) -> bool {
        instances > 1 && idle.bytes >= self.primary_from_bytes && idle.outlived(self.primary)
    }
}

#[derive(Debug, Clone, Copy)]
pub(super) struct Idle {
    running: bool,
    since: Duration,
    bytes: usize,
}

impl Idle {
    pub(super) fn of(parked: &Parked, now: Instant) -> Self {
        Self {
            running: parked.running || parked.programs.any_running(),
            since: now.saturating_duration_since(parked.since),
            bytes: parked.instance.memory_bytes(),
        }
    }

    pub(super) fn outlived(self, lifetime: Duration) -> bool {
        !self.running && self.since >= lifetime
    }
}

impl Pool {
    pub(super) fn reclaim(&self, now: Instant) {
        let spent: Vec<Parked> = {
            let mut idle = self.idle.lock().unwrap_or_else(PoisonError::into_inner);
            let (spent, kept) = std::mem::take(&mut *idle)
                .into_iter()
                .partition(|parked| self.spent(parked, now));
            *idle = kept;
            spent
        };
        self.readers.reclaim(self.lifetimes, now);
        if spent.iter().any(|parked| parked.role == Role::Primary) {
            self.primary_up.store(false, Ordering::Release);
        }
        if !spent.is_empty() {
            tracing::debug!(module = %self.module, dropped = spent.len(), "idle instances dropped to free their memory");
        }
    }

    fn spent(&self, parked: &Parked, now: Instant) -> bool {
        let idle = Idle::of(parked, now);
        match parked.role {
            Role::Worker => idle.outlived(self.lifetimes.worker),
            Role::Primary => self.lifetimes.retires_primary(idle, self.instances),
        }
    }
}

#[cfg(test)]
mod tests;
