//! The live-session store: the heartbeat map and its upsert/list/reap lifecycle.
//! An ended session is handed to [`history::record`] on the way out.

use std::collections::HashMap;
use std::sync::{Arc, RwLock};
use std::time::{Duration, Instant};

use kroma_primitives::now_secs;
use serde::Serialize;

use crate::db::Pool;
use crate::infra::events::{Bus, ServerEvent};
use crate::model::MediaItem;

use super::snapshot::{Snapshot, snapshot};

mod history;
mod left_open;

pub use history::record;

// Clients heartbeat every ~10s, so this tolerates a couple of missed beats.
pub(super) const SESSION_TTL: Duration = Duration::from_secs(30);
const PLAYING: &str = "playing";
pub(super) const REAP_INTERVAL: Duration = Duration::from_secs(10);

#[derive(Default)]
pub struct Ping {
    pub session_id: String,
    pub item_id: String,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    pub state: String,
    pub mode: String,
    pub player: String,
    pub device: String,
    pub audio: Option<String>,
    pub subtitle: Option<String>,
}

impl Ping {
    /// A beat from a player that is playing holds background media work to one
    /// pass at a time until its session would expire, so a library scan does
    /// not take the disk from the film.
    pub fn hold_back_background_work(&self) {
        if self.state == PLAYING {
            kroma_media::ffmpeg_gate::lease(SESSION_TTL);
        }
    }
}

/// Who a beat comes from, and where they watch.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Watcher {
    pub user_id: String,
    pub username: String,
    /// `LAN` or `WAN`.
    pub network: String,
    pub ip: String,
}

/// A live playback session, serialized for the admin API.
#[derive(Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Session {
    pub id: String,
    #[serde(flatten)]
    pub watcher: Watcher,
    pub item_id: String,
    #[serde(flatten)]
    pub shown: Snapshot,
    pub subtitle: String,
    // `direct` | `transcode`.
    pub mode: String,
    pub player: String,
    pub device: String,
    // `playing` | `paused`.
    pub state: String,
    pub position_ms: i64,
    pub duration_ms: Option<i64>,
    // Unix seconds, server clock.
    pub started_at: i64,
    #[serde(skip)]
    last_seen: Instant,
    #[serde(skip)]
    moved_at: Instant,
    // Time this session has actually spent playing, summed across the gaps
    // between beats. Not the wall clock: a paused player still beats, and an
    // abandoned one is reaped a TTL after its viewer left.
    #[serde(skip)]
    played_ms: i64,
}

impl Session {
    fn opened(ping: &Ping, item: Option<&MediaItem>) -> Self {
        Self {
            id: ping.session_id.clone(),
            watcher: Watcher::default(),
            item_id: ping.item_id.clone(),
            shown: item.map(snapshot).unwrap_or_default(),
            subtitle: String::new(),
            mode: String::new(),
            player: ping.player.clone(),
            device: ping.device.clone(),
            state: String::new(),
            position_ms: 0,
            duration_ms: None,
            started_at: now_secs(),
            last_seen: Instant::now(),
            moved_at: Instant::now(),
            played_ms: 0,
        }
    }

    fn beat(&mut self, ping: Ping, watcher: Watcher) {
        self.count_what_played();
        self.watcher = watcher;
        if self.position_ms != ping.position_ms {
            self.moved_at = Instant::now();
        }
        self.position_ms = ping.position_ms;
        self.duration_ms = ping.duration_ms.or(self.duration_ms);
        self.state = ping.state;
        self.mode = ping.mode;
        if let Some(audio) = ping.audio {
            self.shown.audio_label = audio;
        }
        if let Some(subtitle) = ping.subtitle {
            self.subtitle = subtitle;
        }
    }

    // The interval that just ended was spent in the state the previous beat gave. Past the
    // lifetime the server had given up on the session, so a longer gap is capped.
    fn count_what_played(&mut self) {
        let silence = std::mem::replace(&mut self.last_seen, Instant::now()).elapsed();
        if self.state == PLAYING {
            self.played_ms += silence.min(SESSION_TTL).as_millis() as i64;
        }
    }

    /// How long ago a beat last found the playhead somewhere else.
    pub fn stood_still(&self) -> Duration {
        self.moved_at.elapsed()
    }

    fn live(&self) -> bool {
        self.last_seen.elapsed() < SESSION_TTL
    }
}

/// What one heartbeat did to the live map.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Beat {
    Opened,
    Refreshed,
    Refused,
}

// Long enough that in-flight heartbeats can't re-register a terminated session.
const TERMINATE_GRACE: Duration = Duration::from_secs(60);

/// Shared, cheap-to-clone handle to the live-session map.
#[derive(Clone)]
pub struct Registry {
    inner: Arc<RwLock<HashMap<String, Session>>>,
    terminated: Arc<RwLock<HashMap<String, Instant>>>,
}

impl Registry {
    pub fn new() -> Self {
        Registry {
            inner: Arc::new(RwLock::new(HashMap::new())),
            terminated: Arc::new(RwLock::new(HashMap::new())),
        }
    }

    /// Drops the session and remembers the id, so its next heartbeat won't recreate it.
    pub fn terminate(&self, session_id: &str) -> Option<Session> {
        self.terminated
            .write()
            .unwrap()
            .insert(session_id.to_string(), Instant::now());
        self.inner.write().unwrap().remove(session_id)
    }

    /// Whether a ping for `session_id` should be refused rather than recreated.
    pub fn is_recently_terminated(&self, session_id: &str) -> bool {
        let mut map = self.terminated.write().unwrap();
        map.retain(|_, at| at.elapsed() < TERMINATE_GRACE);
        map.contains_key(session_id)
    }

    /// [`Self::is_recently_terminated`], with the grace counted anew: a player
    /// nothing else can stop stays out for as long as it goes on asking.
    pub fn keep_out(&self, session_id: &str) -> bool {
        let ended = self.is_recently_terminated(session_id);
        if ended {
            let mut map = self.terminated.write().unwrap();
            map.insert(session_id.to_string(), Instant::now());
        }
        ended
    }

    /// Lets an ended session open again, for a player that keeps one id from a
    /// viewing to the next.
    pub fn readmit(&self, session_id: &str) {
        self.terminated.write().unwrap().remove(session_id);
    }

    /// Opens the session on first sight, then refreshes it. The row belongs to
    /// the account that opened it: a beat from anyone else is [`Beat::Refused`]
    /// and writes nothing, under the one write lock the check shares with the
    /// write, so the viewer the dashboard names cannot be whoever beat last.
    ///
    /// `item` is only read on first sight, to build the title/streams snapshot.
    pub fn upsert(&self, ping: Ping, watcher: Watcher, item: Option<&MediaItem>) -> Beat {
        let mut map = self.inner.write().unwrap();
        let live = map.get(&ping.session_id);
        if live.is_some_and(|session| session.watcher.user_id != watcher.user_id) {
            return Beat::Refused;
        }
        let beat = live.map_or(Beat::Opened, |_| Beat::Refreshed);
        map.entry(ping.session_id.clone())
            .or_insert_with(|| Session::opened(&ping, item))
            .beat(ping, watcher);
        beat
    }

    pub fn contains(&self, session_id: &str) -> bool {
        self.inner.read().unwrap().contains_key(session_id)
    }

    pub fn get(&self, session_id: &str) -> Option<Session> {
        self.inner.read().unwrap().get(session_id).cloned()
    }

    /// Unauthenticated by design - callers acting on a viewer's request must use
    /// [`Registry::remove_owned`] instead.
    pub fn remove(&self, session_id: &str) -> Option<Session> {
        self.inner.write().unwrap().remove(session_id)
    }

    /// Removes ONLY if `user_id` is the viewer watching it, so no account can end
    /// another's playback by naming their session id. Returns `None` both for an
    /// unknown id and for someone else's, so it cannot probe which sessions exist;
    /// one write lock covers lookup and removal, so racing stops cannot interleave.
    pub fn remove_owned(&self, session_id: &str, user_id: &str) -> Option<Session> {
        let mut sessions = self.inner.write().unwrap();
        sessions
            .get(session_id)
            .filter(|session| session.watcher.user_id == user_id)?;
        sessions.remove(session_id)
    }

    /// Live (non-stale) sessions only, newest first.
    pub fn list(&self) -> Vec<Session> {
        let mut v: Vec<Session> = self
            .inner
            .read()
            .unwrap()
            .values()
            .filter(|s| s.live())
            .cloned()
            .collect();
        v.sort_by_key(|b| std::cmp::Reverse(b.started_at));
        v
    }

    pub fn user_online(&self, user_id: &str) -> bool {
        self.inner
            .read()
            .unwrap()
            .values()
            .any(|s| s.watcher.user_id == user_id && s.live())
    }

    fn drain_stale(&self) -> Vec<Session> {
        let mut map = self.inner.write().unwrap();
        let stale: Vec<String> = map
            .iter()
            .filter(|(_, s)| !s.live())
            .map(|(k, _)| k.clone())
            .collect();
        stale.into_iter().filter_map(|k| map.remove(&k)).collect()
    }

    /// Evicts stale sessions and logs each to history.
    pub fn spawn_reaper(&self, pool: Pool, events: Bus) {
        let reg = self.clone();
        tokio::spawn(async move {
            loop {
                tokio::time::sleep(REAP_INTERVAL).await;
                let ended = reg.drain_stale();
                if ended.is_empty() {
                    continue;
                }
                for s in &ended {
                    record(&pool, s);
                }
                events.publish(ServerEvent::PlaybackStopped {
                    count: reg.list().len(),
                });
            }
        });
    }
}

impl Default for Registry {
    fn default() -> Self {
        Self::new()
    }
}

#[cfg(test)]
mod test_support;
#[cfg(test)]
mod tests;
