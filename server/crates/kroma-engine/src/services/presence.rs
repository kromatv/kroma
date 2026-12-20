//! Whether a person is looking through KROMA right now, told to modules so
//! background work that takes the disk can give way to them.

use std::sync::atomic::{AtomicI64, Ordering};

use serde::Serialize;

use crate::infra::events::Bus;
use crate::state::AppState;

/// The topic modules hear while someone browses: once a minute at most, for as
/// long as screens keep being asked for.
pub const BROWSING: &str = "presence.browsing";

const TELL_EVERY_MS: i64 = 60_000;
const BROWSING_LASTS_MS: i64 = 3 * 60_000;
const REFRESH_AFTER_A_CHANGE_MS: i64 = 30_000;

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
    /// unless they heard it less than a minute ago. A screen asked for in the
    /// half minute after a catalogue change is an open app refreshing on its
    /// own, and tells nothing.
    pub fn seen(&self, now_ms: i64) {
        if now_ms.saturating_sub(self.bus.catalog_changed_at_ms()) < REFRESH_AFTER_A_CHANGE_MS {
            return;
        }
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

    /// Whether modules were told someone browses less than three minutes
    /// before `now_ms`.
    pub fn browsing(&self, now_ms: i64) -> bool {
        now_ms.saturating_sub(self.told_at_ms.load(Ordering::Acquire)) < BROWSING_LASTS_MS
    }
}

/// Whether a title plays or someone browsed in the last three minutes: what the
/// background passes that take the disk give way to.
pub fn anyone_there(state: &AppState, now_ms: i64) -> bool {
    !state.playback.list().is_empty() || state.presence.browsing(now_ms)
}

#[cfg(test)]
mod tests;
