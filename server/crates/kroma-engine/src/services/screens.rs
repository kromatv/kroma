//! The screens signed-in devices offered to describe, and the requests an admin
//! has open against them. In memory only: a screen is listed for as long as the
//! event socket that said hello stays open, and a request for as long as the
//! call waiting on it.

mod screen;

#[cfg(test)]
mod tests;

use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use kroma_primitives::clean_label;
use serde::Serialize;

use crate::infra::awaited::{Awaited, Awaiting};

pub use screen::{PropValue, Screen, ScreenBox, ScreenClip, ScreenRow, MAX_ROWS};

/// How long a request waits for its device to answer.
pub const REPLY_TIMEOUT: Duration = Duration::from_secs(5);
const MAX_SCREENS_PER_USER: usize = 16;
const MAX_SCREENS: usize = 256;
const MAX_PENDING_PER_USER: usize = 4;
const MAX_NAME: usize = 48;
const MAX_PLATFORM: usize = 32;

/// One live screen, as its own account's roster lists it.
#[derive(Clone, Debug, PartialEq, Eq, Serialize)]
pub struct ScreenDevice {
    pub id: String,
    pub name: String,
    pub platform: String,
}

/// The account and the event socket a message arrived on.
#[derive(Clone, Copy, Debug)]
pub struct Origin<'a> {
    pub user_id: &'a str,
    pub connection: u64,
}

/// A device's answer to one request.
#[derive(Debug)]
pub struct ScreenReply {
    pub request_id: String,
    pub screen: Screen,
}

/// Why a request was not sent. `Unknown` covers a missing screen and another
/// account's alike.
#[derive(Debug, PartialEq, Eq)]
pub enum Refused {
    Unknown,
    Busy,
}

struct Entry {
    owner: String,
    device: ScreenDevice,
    connection: u64,
}

/// The screen a request went to, of one account.
#[derive(Clone, PartialEq, Eq)]
pub struct Addressee {
    owner: String,
    screen_id: String,
}

#[derive(Default)]
struct Inner {
    roster: Vec<Entry>,
}

impl Inner {
    fn speaks_for(&self, from: Origin<'_>, to: &Addressee) -> bool {
        to.owner == from.user_id
            && self.roster.iter().any(|e| {
                e.connection == from.connection
                    && e.owner == to.owner
                    && e.device.id == to.screen_id
            })
    }

    fn has_room(&self, user_id: &str) -> bool {
        let own = self.roster.iter().filter(|e| e.owner == user_id).count();
        own < MAX_SCREENS_PER_USER && self.roster.len() < MAX_SCREENS
    }

    fn lists(&self, to: &Addressee) -> bool {
        self.roster
            .iter()
            .any(|e| e.owner == to.owner && e.device.id == to.screen_id)
    }
}

/// One open request, closed when dropped, whichever way the wait ended.
pub type Asked<'a> = Awaiting<'a, Addressee, Screen>;

/// The roster of live screens and the requests waiting on them.
#[derive(Default)]
pub struct Screens {
    inner: Mutex<Inner>,
    pending: Awaited<Addressee, Screen>,
}

impl Screens {
    /// Lists `device` as the screen on `from`'s socket, in place of whatever
    /// that socket, or an older socket of the same account, listed before.
    /// False when the id is malformed or the roster is full.
    pub fn hello(&self, from: Origin<'_>, device: ScreenDevice) -> bool {
        if !kroma_primitives::valid_device_id(&device.id) {
            return false;
        }
        let device = ScreenDevice {
            name: clean_label(&device.name, MAX_NAME),
            platform: clean_label(&device.platform, MAX_PLATFORM),
            id: device.id,
        };
        let mut inner = self.lock();
        inner.roster.retain(|e| {
            e.connection != from.connection && (e.owner != from.user_id || e.device.id != device.id)
        });
        if !inner.has_room(from.user_id) {
            return false;
        }
        inner.roster.push(Entry {
            owner: from.user_id.to_string(),
            device,
            connection: from.connection,
        });
        true
    }

    /// Drops the screen a closed socket listed, and fails the requests that
    /// were waiting on it.
    pub fn forget(&self, connection: u64) {
        let mut inner = self.lock();
        let gone: Vec<Addressee> = inner
            .roster
            .iter()
            .filter(|e| e.connection == connection)
            .map(|e| Addressee {
                owner: e.owner.clone(),
                screen_id: e.device.id.clone(),
            })
            .collect();
        inner.roster.retain(|e| e.connection != connection);
        drop(inner);
        self.pending.close(|to| gone.contains(to));
    }

    /// The live screens signed in as `user_id`.
    pub fn roster(&self, user_id: &str) -> Vec<ScreenDevice> {
        let inner = self.lock();
        inner
            .roster
            .iter()
            .filter(|e| e.owner == user_id)
            .map(|e| e.device.clone())
            .collect()
    }

    /// Opens a request to `user_id`'s screen `screen_id`. The request stays
    /// open until the returned [`Asked`] is answered or dropped.
    pub fn ask(&self, user_id: &str, screen_id: &str) -> Result<Asked<'_>, Refused> {
        let to = Addressee {
            owner: user_id.to_string(),
            screen_id: screen_id.to_string(),
        };
        if !self.lock().lists(&to) {
            return Err(Refused::Unknown);
        }
        self.pending
            .open_within(to, MAX_PENDING_PER_USER, |open| open.owner == user_id)
            .ok_or(Refused::Busy)
    }

    /// Hands `reply` to the request waiting on it, when it comes from the
    /// socket that said hello as the screen the request names. False otherwise.
    pub fn answer(&self, from: Origin<'_>, reply: ScreenReply) -> bool {
        if !reply.screen.within_bounds() {
            return false;
        }
        let accepted = self
            .pending
            .addressee(&reply.request_id)
            .is_some_and(|to| self.lock().speaks_for(from, &to));
        accepted && self.pending.settle(&reply.request_id, reply.screen)
    }

    fn lock(&self) -> MutexGuard<'_, Inner> {
        self.inner.lock().unwrap_or_else(PoisonError::into_inner)
    }
}
