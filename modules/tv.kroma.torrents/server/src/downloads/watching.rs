//! Downloads give way to a title that plays and to someone browsing. While the
//! core says a viewing is open, or that someone asked for a screen in the last
//! three minutes, the engine's download ceiling drops to the module's
//! `downKbpsWhileWatching` setting, so a burst of writes and peer traffic never
//! takes the disk and the memory a player or a page is waiting on.

use std::collections::HashMap;
use std::time::{Duration, Instant};

use kroma::host::{config, HostCtx};
use serde::Deserialize;

use super::throughput::{bps_setting, kbps_as_bps, DOWN_KBPS_KEY};
use super::DownloadManager;

/// The bus topics a viewing turns on.
pub const VIEWING_TOPICS: [&str; 6] = [
    "viewing.started",
    "viewing.paused",
    "viewing.resumed",
    "viewing.credits",
    "viewing.ended",
    "viewing.stopped",
];

/// The bus topic the core sends while someone browses, once a minute at most.
pub const BROWSING_TOPIC: &str = "presence.browsing";

const CLOSING_TOPICS: [&str; 2] = ["viewing.ended", "viewing.stopped"];
const BROWSING_LASTS: Duration = Duration::from_secs(3 * 60);
const DEFAULT_KBPS_WHILE_WATCHING: i64 = 5120;
const FORGET_AFTER: Duration = Duration::from_secs(6 * 60 * 60);
const SETTING_FRESH_FOR: Duration = Duration::from_secs(60);

/// One `viewing.*` event, as far as downloads care: which playback session
/// turned, and how.
#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Viewing {
    #[serde(rename = "type")]
    pub topic: String,
    pub session_id: String,
}

#[derive(Default)]
pub(super) struct Watching {
    open: HashMap<String, Instant>,
    browsed: Option<Instant>,
    slowed: bool,
    ceiling: Option<(Instant, Option<u32>)>,
}

impl Watching {
    fn hear(&mut self, viewing: &Viewing, now: Instant) {
        if CLOSING_TOPICS.contains(&viewing.topic.as_str()) {
            self.open.remove(&viewing.session_id);
        } else {
            self.open.insert(viewing.session_id.clone(), now);
        }
    }

    fn hear_browsing(&mut self, now: Instant) {
        self.browsed = Some(now);
    }

    fn anyone(&mut self, now: Instant) -> bool {
        self.open
            .retain(|_, heard| now.saturating_duration_since(*heard) < FORGET_AFTER);
        let browsing = self
            .browsed
            .is_some_and(|at| now.saturating_duration_since(at) < BROWSING_LASTS);
        browsing || !self.open.is_empty()
    }

    fn turned(&mut self, now: Instant) -> Option<bool> {
        let anyone = self.anyone(now);
        (std::mem::replace(&mut self.slowed, anyone) != anyone).then_some(anyone)
    }

    fn ceiling(&mut self, now: Instant, read: impl FnOnce() -> Option<u32>) -> Option<u32> {
        match self.ceiling {
            Some((at, ceiling)) if now.saturating_duration_since(at) < SETTING_FRESH_FOR => ceiling,
            _ => {
                let ceiling = read();
                self.ceiling = Some((now, ceiling));
                ceiling
            }
        }
    }
}

#[derive(Deserialize)]
#[serde(default, rename_all = "camelCase")]
struct Settings {
    down_kbps_while_watching: i64,
}

impl Default for Settings {
    fn default() -> Self {
        Self {
            down_kbps_while_watching: DEFAULT_KBPS_WHILE_WATCHING,
        }
    }
}

fn ceiling_while_watching() -> Option<u32> {
    let settings: Settings = config::read().unwrap_or_default();
    kbps_as_bps(settings.down_kbps_while_watching)
}

fn tell(turn: Option<bool>) {
    match turn {
        Some(true) => tracing::info!("someone is watching or browsing; downloads slow down"),
        Some(false) => tracing::info!("nobody is watching or browsing; downloads go back to full speed"),
        None => {}
    }
}

fn lowest(a: Option<u32>, b: Option<u32>) -> Option<u32> {
    match (a, b) {
        (Some(a), Some(b)) => Some(a.min(b)),
        (a, b) => a.or(b),
    }
}

impl DownloadManager {
    /// Fold one `viewing.*` event into the viewings this module knows are open.
    pub fn hear_viewing(&self, viewing: &Viewing) {
        let now = Instant::now();
        let mut watching = self.watching.lock().unwrap();
        watching.hear(viewing, now);
        tell(watching.turned(now));
    }

    /// Note that the core said someone is browsing, as [`BROWSING_TOPIC`].
    pub fn hear_browsing(&self) {
        let now = Instant::now();
        let mut watching = self.watching.lock().unwrap();
        watching.hear_browsing(now);
        tell(watching.turned(now));
    }

    /// The download ceiling to hold right now: the admin's own, lowered to the
    /// one for while someone watches or browses when they do. Blocking.
    pub(super) fn download_ceiling(&self, host: &dyn HostCtx) -> Option<u32> {
        let set = bps_setting(host, DOWN_KBPS_KEY);
        let mut watching = self.watching.lock().unwrap();
        let now = Instant::now();
        tell(watching.turned(now));
        if !watching.slowed {
            return set;
        }
        lowest(set, watching.ceiling(now, ceiling_while_watching))
    }
}

#[cfg(test)]
mod tests;
