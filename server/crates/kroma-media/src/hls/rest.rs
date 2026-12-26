//! A remux nobody reads rests where it is. Left running, it goes on pulling the
//! film off the disk at twice its speed for minutes after its viewer left, off
//! the same disk the pages they went back to are read from.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use tokio::process::Child;
use tokio::time::sleep;

use super::key::program_of;
use super::produced::FILE_WAIT;
use super::reclaim::is_quiet;
use super::session::{Session, Sessions};

const UNREAD: Duration = FILE_WAIT.saturating_add(LOOK_AGAIN);
const LOOK_AGAIN: Duration = Duration::from_secs(5);

/// When a remux rested, and for how long.
#[derive(Default)]
pub(super) struct Rest(Mutex<Spells>);

#[derive(Default)]
struct Spells {
    since: Option<Instant>,
    before: Duration,
    awaits_play: bool,
}

impl Rest {
    /// Whether it rests for having been started ahead of a Play nobody pressed.
    pub(super) fn awaits_play(&self) -> bool {
        self.spells().awaits_play
    }

    fn is_resting(&self) -> bool {
        self.spells().since.is_some()
    }

    /// The share of its time a remux opened at `opened_at` has been at work,
    /// which ffmpeg does not know of when it says how fast it goes.
    pub(super) fn share_at_work(&self, opened_at: Instant) -> f32 {
        let spells = self.spells();
        let until = spells.since.unwrap_or_else(Instant::now);
        let open = until.duration_since(opened_at).as_secs_f32();
        if open > 0.0 {
            1.0 - spells.before.as_secs_f32() / open
        } else {
            1.0
        }
    }

    fn begin(&self, child: &Child) {
        let mut spells = self.spells();
        if spells.since.is_none() && child.id().is_some_and(process::pause) {
            spells.since = Some(Instant::now());
        }
    }

    fn end(&self, child: &Child) {
        let mut spells = self.spells();
        spells.awaits_play = false;
        if let Some(since) = spells.since.take() {
            spells.before += since.elapsed();
            child.id().map(process::resume);
        }
    }

    fn spells(&self) -> MutexGuard<'_, Spells> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

impl Session {
    pub(super) async fn touch(&self) {
        *self.last_access.lock().await = Instant::now();
        self.keep();
        self.rest.end(&*self.child.lock().await);
    }

    pub(super) async fn is_being_played(&self, now: Instant) -> bool {
        !self.rest.is_resting() && !is_quiet(*self.last_access.lock().await, now)
    }

    async fn rest_until_played(&self) {
        let child = self.child.lock().await;
        if *self.last_access.lock().await == self.opened_at {
            self.rest.spells().awaits_play = true;
            self.rest.begin(&child);
        }
    }

    async fn rest_unless_read_since(&self, moment: Instant) {
        let child = self.child.lock().await;
        if *self.last_access.lock().await <= moment {
            self.rest.begin(&child);
        }
    }
}

/// Rests a remux started ahead of Play once it is dropped: with the answer, or
/// with the request of someone who went on to another title before it.
pub(super) struct Unplayed {
    sessions: Arc<Sessions>,
    key: String,
}

impl Unplayed {
    pub(super) fn new(sessions: &Arc<Sessions>, key: String) -> Self {
        Self {
            sessions: sessions.clone(),
            key,
        }
    }
}

impl Drop for Unplayed {
    fn drop(&mut self) {
        let (sessions, key) = (self.sessions.clone(), std::mem::take(&mut self.key));
        tokio::spawn(async move { sessions.rest_until_played(&key).await });
    }
}

impl Sessions {
    pub(super) async fn rest_until_played(&self, key: &str) {
        let session = self.inner.lock().await.get(key).cloned();
        if let Some(session) = session {
            session.opening().await;
            session.rest_until_played().await;
        }
    }

    pub(super) async fn rest_item(&self, item_id: &str) {
        let now = Instant::now();
        for (key, session) in self.all().await {
            if program_of(&key).is_some_and(|(item, _)| item == item_id) {
                session.rest_unless_read_since(now).await;
            }
        }
    }

    pub(super) async fn rest_unread(&self) {
        let Some(moment) = Instant::now().checked_sub(UNREAD) else {
            return;
        };
        for (_, session) in self.all().await {
            session.rest_unless_read_since(moment).await;
        }
    }

    pub(super) fn keep_resting_unread(self: &Arc<Self>) {
        let this = self.clone();
        tokio::spawn(async move {
            loop {
                sleep(LOOK_AGAIN).await;
                this.rest_unread().await;
            }
        });
    }

    pub(super) async fn all(&self) -> Vec<(String, Arc<Session>)> {
        let map = self.inner.lock().await;
        map.iter()
            .map(|(key, session)| (key.clone(), session.clone()))
            .collect()
    }
}

#[cfg(unix)]
mod process {
    pub(super) fn pause(pid: u32) -> bool {
        signal(pid, libc::SIGSTOP)
    }

    pub(super) fn resume(pid: u32) -> bool {
        signal(pid, libc::SIGCONT)
    }

    fn signal(pid: u32, signal: libc::c_int) -> bool {
        // SAFETY: kill takes two integers and reads no memory of ours.
        libc::pid_t::try_from(pid).is_ok_and(|pid| unsafe { libc::kill(pid, signal) == 0 })
    }
}

#[cfg(not(unix))]
mod process {
    pub(super) const fn pause(_pid: u32) -> bool {
        false
    }

    pub(super) const fn resume(_pid: u32) -> bool {
        false
    }
}

#[cfg(all(test, unix))]
mod tests;
