//! Downloads give way to a title that plays. While the core says a viewing is
//! open, the engine's download ceiling drops to the module's
//! `downKbpsWhileWatching` setting, so a burst of writes and peer traffic never
//! takes the disk and the memory a player is waiting on.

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

const CLOSING_TOPICS: [&str; 2] = ["viewing.ended", "viewing.stopped"];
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

    fn anyone(&mut self, now: Instant) -> bool {
        self.open
            .retain(|_, heard| now.saturating_duration_since(*heard) < FORGET_AFTER);
        !self.open.is_empty()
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
        let before = watching.anyone(now);
        watching.hear(viewing, now);
        let after = watching.anyone(now);
        match (before, after) {
            (false, true) => tracing::info!("a title is playing; downloads slow down"),
            (true, false) => tracing::info!("nothing plays any more; downloads go back to full speed"),
            _ => {}
        }
    }

    /// The download ceiling to hold right now: the admin's own, lowered to the
    /// one for while a title plays when one does. Blocking.
    pub(super) fn download_ceiling(&self, host: &dyn HostCtx) -> Option<u32> {
        let set = bps_setting(host, DOWN_KBPS_KEY);
        let mut watching = self.watching.lock().unwrap();
        let now = Instant::now();
        if !watching.anyone(now) {
            return set;
        }
        lowest(set, watching.ceiling(now, ceiling_while_watching))
    }
}

#[cfg(test)]
mod tests;
