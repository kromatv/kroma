//! Whether a person is looking through KROMA right now, told to modules so
//! background work that takes the disk can give way to them.

use std::sync::atomic::{AtomicI64, Ordering};

use serde::Serialize;

use crate::infra::events::Bus;

/// The topic modules hear while someone browses: once a minute at most, for as
/// long as screens keep being asked for.
pub const BROWSING: &str = "presence.browsing";

const TELL_EVERY_MS: i64 = 60_000;

#[derive(Serialize)]
struct Told {
    #[serde(rename = "type")]
    topic: &'static str,
}

/// When modules were last told that someone browses.
pub struct Presence {
    told_at_ms: AtomicI64,
    bus: Bus,
}

impl Presence {
    pub fn new(bus: Bus) -> Self {
        Self {
            told_at_ms: AtomicI64::new(i64::MIN),
            bus,
        }
    }

    /// Someone asked for a screen at `now_ms`: tells modules [`BROWSING`]
    /// unless they heard it less than a minute ago.
    pub fn seen(&self, now_ms: i64) {
        let told = self.told_at_ms.load(Ordering::Relaxed);
        if now_ms.saturating_sub(told) < TELL_EVERY_MS {
            return;
        }
        let claimed =
            self.told_at_ms
                .compare_exchange(told, now_ms, Ordering::AcqRel, Ordering::Relaxed);
        if claimed.is_ok() {
            self.bus.publish_to_modules(&Told { topic: BROWSING });
        }
    }
}

#[cfg(test)]
mod tests;
