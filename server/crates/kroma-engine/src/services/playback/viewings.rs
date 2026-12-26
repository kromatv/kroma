//! What modules hear of a viewing, on the topics `viewing.*`: that it started,
//! paused for more than a moment, resumed, reached its credits, and ended or
//! stopped short. Only modules hear it; no client socket does.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use serde::Serialize;
use tokio::time::Instant;

use super::registry::{REAP_INTERVAL, SESSION_TTL};
use crate::db::ItemMarks;
use crate::infra::events::Bus;
use crate::model::Kind;

const PAUSE_GRACE: Duration = Duration::from_secs(3);

/// A viewing as a module reads it on every turn: the session, the account
/// playing it and its device, the title, where the player is, and whether the
/// device is in the server's house.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Viewing {
    pub session_id: String,
    pub user_id: String,
    pub device: Device,
    pub item_id: String,
    pub kind: Kind,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    pub home: bool,
}

/// The device a viewing plays on: its id in the account's device list when
/// the server knows it, and the name its player gave.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct Device {
    pub id: Option<String>,
    pub name: String,
}

/// What tells a viewing that ended from one stopped short: the title's credits
/// and runtime, and the share of the runtime that finishes it.
#[derive(Debug, Clone, Copy)]
pub struct Ending {
    pub marks: ItemMarks,
    pub played_percent: i64,
}

/// Where a player is, as one beat reports it.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Playhead {
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    pub paused: bool,
}

const STARTED: &str = "viewing.started";
const PAUSED: &str = "viewing.paused";
const RESUMED: &str = "viewing.resumed";
const CREDITS: &str = "viewing.credits";
const ENDED: &str = "viewing.ended";
const STOPPED: &str = "viewing.stopped";

#[derive(Serialize)]
struct Told<'a> {
    #[serde(rename = "type")]
    topic: &'static str,
    #[serde(flatten)]
    viewing: &'a Viewing,
}

struct Followed {
    viewing: Viewing,
    ending: Ending,
    paused_since: Option<Instant>,
    told_paused: bool,
    told_credits: bool,
    heard: Instant,
}

impl Followed {
    fn hear(&mut self, at: Playhead, now: Instant) -> Vec<&'static str> {
        self.heard = now;
        self.viewing.position_ms = at.position_ms;
        self.viewing.duration_ms = at.duration_ms.or(self.viewing.duration_ms);
        let mut turns = Vec::new();
        if at.paused {
            self.paused_since.get_or_insert(now);
        } else {
            self.paused_since = None;
            if std::mem::take(&mut self.told_paused) {
                turns.push(RESUMED);
            }
        }
        let credits = self.ending.marks.credits_ms;
        if !self.told_credits && credits.is_some_and(|c| at.position_ms >= c) {
            self.told_credits = true;
            turns.push(CREDITS);
        }
        turns
    }

    fn last_turn(&self) -> &'static str {
        let runtime = self.viewing.duration_ms.filter(|d| *d > 0);
        let marks = self.ending.marks;
        let at = self.viewing.position_ms;
        let percent = self.ending.played_percent;
        let finished =
            kroma_domain::finished(at, runtime.or(marks.runtime_ms), marks.credits_ms, percent);
        if finished || self.told_credits {
            ENDED
        } else {
            STOPPED
        }
    }
}

/// The viewings modules are told about, keyed by playback session id.
#[derive(Clone)]
pub struct Viewings {
    live: Arc<Mutex<HashMap<String, Followed>>>,
    bus: Bus,
}

impl Viewings {
    pub fn new(bus: Bus) -> Self {
        Self {
            live: Arc::default(),
            bus,
        }
    }

    /// Follow a viewing and tell modules it started. A session already
    /// followed is left as it is.
    pub fn open(&self, viewing: Viewing, ending: Ending) {
        let mut live = self.lock();
        if live.contains_key(&viewing.session_id) {
            return;
        }
        self.tell(STARTED, &viewing);
        let followed = Followed {
            viewing,
            ending,
            paused_since: None,
            told_paused: false,
            told_credits: false,
            heard: Instant::now(),
        };
        live.insert(followed.viewing.session_id.clone(), followed);
    }

    /// Fold one beat into a followed viewing. Resuming after a pause modules
    /// heard of, and reaching the credits, are told at once; a pause only once
    /// it has lasted three seconds, so a brief one tells nobody.
    pub fn beat(&self, session_id: &str, at: Playhead) {
        let now = Instant::now();
        let mut live = self.lock();
        let Some(followed) = live.get_mut(session_id) else {
            return;
        };
        for turn in followed.hear(at, now) {
            self.tell(turn, &followed.viewing);
        }
        if followed.paused_since == Some(now) {
            self.confirm_pause_later(session_id.to_string(), now);
        }
    }

    /// Stop following a viewing and tell modules how it went: `ended` past its
    /// credits or the played share of its runtime, `stopped` short of them.
    pub fn close(&self, session_id: &str) {
        let Some(followed) = self.lock().remove(session_id) else {
            return;
        };
        self.tell(followed.last_turn(), &followed.viewing);
    }

    /// Close every viewing no beat has reached for as long as the live-session
    /// registry keeps a silent session. Spawned once at boot.
    pub fn spawn_reaper(&self) {
        let viewings = self.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(REAP_INTERVAL).await;
                viewings.reap(Instant::now());
            }
        });
    }

    fn reap(&self, now: Instant) {
        let silent: Vec<String> = self
            .lock()
            .iter()
            .filter(|(_, followed)| now.duration_since(followed.heard) >= SESSION_TTL)
            .map(|(id, _)| id.clone())
            .collect();
        for id in silent {
            self.close(&id);
        }
    }

    fn confirm_pause_later(&self, session_id: String, since: Instant) {
        let viewings = self.clone();
        tokio::spawn(async move {
            tokio::time::sleep_until(since + PAUSE_GRACE).await;
            viewings.confirm_pause(&session_id, since);
        });
    }

    fn confirm_pause(&self, session_id: &str, since: Instant) {
        let mut live = self.lock();
        let still_paused = |f: &&mut Followed| f.paused_since == Some(since) && !f.told_paused;
        if let Some(followed) = live.get_mut(session_id).filter(still_paused) {
            followed.told_paused = true;
            self.tell(PAUSED, &followed.viewing);
        }
    }

    fn tell(&self, topic: &'static str, viewing: &Viewing) {
        self.bus.publish_to_modules(&Told { topic, viewing });
    }

    fn lock(&self) -> MutexGuard<'_, HashMap<String, Followed>> {
        self.live.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

#[cfg(test)]
mod tests;
