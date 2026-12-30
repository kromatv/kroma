//! A pass's slot in the process-wide ffmpeg budget (see [`crate::ffmpeg_gate`]),
//! held until the pass exits, or given back while the pass stands still.

use std::process::Child;
use std::thread::sleep;
use std::time::{Duration, Instant};

use super::{Broken, Terms};
use crate::ffmpeg_gate::{self, Footprint, Permit};
use crate::hls::process;

const LOOK_AGAIN: Duration = Duration::from_millis(250);

type Acquire = fn(Footprint, &dyn Fn() -> bool) -> Option<Permit>;

pub(super) struct Turn<'a> {
    pub(super) terms: &'a Terms<'a>,
    acquire: Acquire,
    wants_rest: &'a dyn Fn() -> bool,
    permit: Option<Permit>,
    rested: Duration,
}

impl<'a> Turn<'a> {
    pub(super) fn kept(terms: &'a Terms) -> Self {
        Self {
            terms,
            acquire: ffmpeg_gate::acquire_cancellable,
            wants_rest: &|| false,
            permit: None,
            rested: Duration::ZERO,
        }
    }

    pub(super) fn awaited(terms: &'a Terms, wants_rest: &'a dyn Fn() -> bool) -> Self {
        Self {
            acquire: ffmpeg_gate::acquire_awaited,
            wants_rest,
            ..Self::kept(terms)
        }
    }

    pub(super) fn aside(terms: &'a Terms) -> Self {
        Self {
            wants_rest: &ffmpeg_gate::is_awaited,
            ..Self::kept(terms)
        }
    }

    pub(super) fn rested(&self) -> Duration {
        self.rested
    }

    pub(super) fn take(&mut self) -> Result<(), Broken> {
        self.wait_for(self.terms.need);
        self.permit.is_some().then_some(()).ok_or(Broken::Cancelled)
    }

    /// Stops `child` for as long as it is asked to rest. What it holds in memory
    /// stays its own meanwhile, so it needs next to nothing to go on.
    pub(super) fn rest(&mut self, child: &Child) {
        if !(self.wants_rest)() || !process::pause(child.id()) {
            return;
        }
        let since = Instant::now();
        self.permit = None;
        self.wait_for(Footprint::LIGHT);
        process::resume(child.id());
        self.rested += since.elapsed();
    }

    fn wait_for(&mut self, need: Footprint) {
        while (self.wants_rest)() {
            if (self.terms.stop)() {
                return;
            }
            sleep(LOOK_AGAIN);
        }
        self.permit = (self.acquire)(need, self.terms.stop);
    }
}

#[cfg(all(test, unix))]
mod tests;
