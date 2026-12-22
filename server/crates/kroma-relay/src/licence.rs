//! What a relay knows of each licence while it carries something for it: how
//! many bytes went out, how fast they may go, and whether they may at all.

use std::collections::HashMap;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Arc, Mutex, MutexGuard, PoisonError};
use std::time::Duration;

use kroma_pass::{Limit, Pass, Used};
use tokio::sync::watch;
use tokio::time::sleep;

use crate::rate::Rate;

const A_DAY: u64 = 24 * 3600;

/// One licence, shared by every connection carried for it.
pub(crate) struct Licence {
    carried: AtomicU64,
    pace: Mutex<Pace>,
    blocked: watch::Sender<bool>,
}

#[derive(Default)]
struct Pace {
    bps: Option<u64>,
    rate: Option<Rate>,
    said_at: u64,
}

impl Licence {
    fn new() -> Self {
        Self {
            carried: AtomicU64::new(0),
            pace: Mutex::default(),
            blocked: watch::Sender::new(false),
        }
    }

    /// Returns when more bytes may go.
    pub(crate) async fn turn(&self) {
        while let Some(wait) = self.wait() {
            sleep(wait).await;
        }
    }

    fn wait(&self) -> Option<Duration> {
        held(&self.pace).rate.as_mut().and_then(Rate::wait)
    }

    pub(crate) fn carried(&self, bytes: usize) {
        self.carried.fetch_add(bytes as u64, Ordering::Relaxed);
        if let Some(rate) = &mut held(&self.pace).rate {
            rate.spend(bytes);
        }
    }

    pub(crate) fn is_blocked(&self) -> bool {
        *self.blocked.borrow()
    }

    /// Returns once the licence may carry nothing more.
    pub(crate) async fn blocked(&self) {
        let _ = self.blocked.subscribe().wait_for(|blocked| *blocked).await;
    }

    fn said_after(&self, when: u64) -> bool {
        held(&self.pace).said_at > when
    }

    fn hear(&self, word: &Limit, said_at: u64) {
        let mut pace = held(&self.pace);
        if pace.bps != word.bps {
            pace.bps = word.bps;
            let last = pace.rate.take();
            pace.rate = word.bps.map(|bps| Rate::of_bits(bps).after(last));
        }
        pace.said_at = said_at;
        self.blocked.send_replace(word.blocked);
    }
}

/// Every licence this relay carried something for in the last day.
#[derive(Default)]
pub(crate) struct Licences(Mutex<HashMap<String, Arc<Licence>>>);

impl Licences {
    /// The licence of `pass`. The last word of the licence service counts: the
    /// speed in this pass, or the limit it answered a report with since. A pass
    /// it made after it blocked a licence lifts that block.
    pub(crate) fn of(&self, pass: &Pass) -> Arc<Licence> {
        let licence = held(&self.0)
            .entry(pass.lic.clone())
            .or_insert_with(|| Arc::new(Licence::new()))
            .clone();
        if !licence.said_after(pass.iat.saturating_sub(1)) {
            let word = Limit {
                lic: pass.lic.clone(),
                bps: pass.bps,
                blocked: false,
            };
            licence.hear(&word, pass.iat);
        }
        licence
    }

    /// The bytes carried since the last call, for the licences that had any.
    pub(crate) fn used(&self) -> Vec<Used> {
        held(&self.0)
            .iter()
            .map(|(id, licence)| Used {
                lic: id.clone(),
                bytes: licence.carried.swap(0, Ordering::Relaxed),
            })
            .filter(|used| used.bytes > 0)
            .collect()
    }

    /// Takes in what the licence service answered a report with, at `now`.
    pub(crate) fn apply(&self, limits: &[Limit], now: u64) {
        let licences = held(&self.0);
        for limit in limits {
            if let Some(licence) = licences.get(&limit.lic) {
                licence.hear(limit, now);
            }
        }
    }

    /// Forgets a licence that has no connection, once no pass older than the
    /// last word on it can still be shown.
    pub(crate) fn forget_the_gone(&self, now: u64) {
        held(&self.0).retain(|_, licence| {
            Arc::strong_count(licence) > 1
                || licence.carried.load(Ordering::Relaxed) > 0
                || licence.said_after(now.saturating_sub(A_DAY))
        });
    }
}

fn held<T>(lock: &Mutex<T>) -> MutexGuard<'_, T> {
    lock.lock().unwrap_or_else(PoisonError::into_inner)
}

#[cfg(test)]
mod tests;
