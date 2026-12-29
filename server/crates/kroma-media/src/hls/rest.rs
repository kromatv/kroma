//! A remux nobody reads rests where it is. Left running, it goes on pulling the
//! film off the disk at twice its speed for minutes after its viewer left, off
//! the same disk the pages they went back to are read from. One that is read
//! rests as well once it is far ahead: a player left paused goes on asking what
//! there is of the film, and would have all of it written. That is for the player
//! of the web client alone, which waits for a playlist that has stopped growing.
//! A phone, a television or a Google Cast TV has one that may give it up.

use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use serde::Serialize;
use tokio::process::Child;
use tokio::time::sleep;

use super::key::program_of;
use super::listing::Detail;
use super::process;
use super::produced::{FILE_WAIT, PLAYLIST};
use super::reclaim::is_quiet;
use super::session::{Session, Sessions};

const UNREAD: Duration = FILE_WAIT.saturating_add(LOOK_AGAIN);
const LOOK_AGAIN: Duration = Duration::from_secs(5);
const FAR_AHEAD_SECONDS: f64 = 600.0;
const RUNNING_LOW_SECONDS: f64 = 300.0;

/// Why a remux rests, which costs this host its files on the disk and nothing
/// else.
#[derive(Clone, Copy, PartialEq, Eq, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum Resting {
    /// Its opening was written ahead of a Play nobody pressed.
    BeforePlay,
    /// Whoever read it left.
    Unread,
    /// It wrote far more of the film than was asked for.
    FarAhead,
}

/// When a remux rested, and for how long.
#[derive(Default)]
pub(super) struct Rest(Mutex<Spells>);

#[derive(Default)]
struct Spells {
    since: Option<Instant>,
    before: Duration,
    why: Option<Resting>,
    has_to_grow: bool,
}

impl Rest {
    /// Whether it rests for having been started ahead of a Play nobody pressed.
    pub(super) fn awaits_play(&self) -> bool {
        self.spells().why == Some(Resting::BeforePlay)
    }

    /// `None` for a remux at work.
    pub(super) fn now(&self) -> Option<Resting> {
        let spells = self.spells();
        spells.since.and(spells.why)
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

    fn begin(&self, child: Option<&Child>, why: Resting) {
        let mut spells = self.spells();
        let begins = spells.since.is_none() && child.is_none_or(paused);
        if begins {
            spells.since = Some(Instant::now());
        }
        if begins || spells.why == Some(Resting::FarAhead) {
            spells.why = Some(why);
        }
    }

    fn end(&self, child: Option<&Child>) {
        let mut spells = self.spells();
        spells.why = None;
        if let Some(since) = spells.since.take() {
            spells.before += since.elapsed();
            child.and_then(Child::id).map(process::resume);
        }
    }

    fn spells(&self) -> MutexGuard<'_, Spells> {
        self.0.lock().unwrap_or_else(PoisonError::into_inner)
    }
}

fn paused(child: &Child) -> bool {
    child.id().is_some_and(process::pause)
}

impl Session {
    // `None` for a session no ffmpeg is at work for.
    pub(super) async fn child(&self) -> Option<tokio::sync::MutexGuard<'_, Child>> {
        match &self.child {
            Some(child) => Some(child.lock().await),
            None => None,
        }
    }

    pub(super) async fn touch(&self) {
        *self.last_access.lock().await = Instant::now();
        self.keep();
        if !self.has_plenty_ahead().await {
            self.rest.end(self.child().await.as_deref());
        }
    }

    pub(super) async fn is_being_played(&self, now: Instant) -> bool {
        let is_left = matches!(self.rest.now(), Some(Resting::BeforePlay | Resting::Unread));
        !is_left && !is_quiet(*self.last_access.lock().await, now)
    }

    pub(super) async fn read_as(&self, detail: Detail) {
        if detail.is_in_parts() {
            return;
        }
        self.rest.spells().has_to_grow = true;
        if self.rest.now() == Some(Resting::FarAhead) {
            self.rest.end(self.child().await.as_deref());
        }
    }

    async fn has_plenty_ahead(&self) -> bool {
        self.rest.now() == Some(Resting::FarAhead) && self.unread().await > RUNNING_LOW_SECONDS
    }

    async fn unread(&self) -> f64 {
        if self.child.is_none() || self.rest.spells().has_to_grow {
            return 0.0;
        }
        let written = self.shelf.text(PLAYLIST).await;
        self.window.unread(&written.unwrap_or_default())
    }

    async fn rest_far_ahead(&self) {
        if self.rest.now().is_none() && self.unread().await >= FAR_AHEAD_SECONDS {
            self.rest
                .begin(self.child().await.as_deref(), Resting::FarAhead);
        }
    }

    async fn rest_until_played(&self) {
        let child = self.child().await;
        if *self.last_access.lock().await == self.opened_at {
            self.rest.spells().why = Some(Resting::BeforePlay);
            self.rest.begin(child.as_deref(), Resting::BeforePlay);
        }
    }

    async fn rest_unless_read_since(&self, moment: Instant) {
        let child = self.child().await;
        if *self.last_access.lock().await <= moment {
            self.rest.begin(child.as_deref(), Resting::Unread);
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
        let Some(session) = session else { return };
        session.opening().await;
        session.rest_until_played().await;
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
        let Some(moment) = Instant::now().checked_sub(UNREAD) else { return };
        for (_, session) in self.all().await {
            session.rest_unless_read_since(moment).await;
        }
    }

    pub(super) async fn rest_far_ahead(&self) {
        for (_, session) in self.all().await {
            session.rest_far_ahead().await;
        }
    }

    pub(super) fn keep_resting(self: &Arc<Self>) {
        let this = self.clone();
        tokio::spawn(async move {
            loop {
                sleep(LOOK_AGAIN).await;
                this.rest_unread().await;
                this.rest_far_ahead().await;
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

#[cfg(all(test, unix))]
mod tests;
