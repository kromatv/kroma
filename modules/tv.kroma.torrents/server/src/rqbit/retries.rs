//! A magnet whose add ended before any peer handed over its metadata is looked up
//! again later, a few times, before its download fails.

use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::{Duration, Instant};

use anyhow::Result;

use super::RqbitEngine;
use super::adding::StillAdding;

const MINUTE: u64 = 60;

pub(super) const WAITS: [Duration; 6] = [
    Duration::from_secs(MINUTE),
    Duration::from_secs(2 * MINUTE),
    Duration::from_secs(5 * MINUTE),
    Duration::from_secs(10 * MINUTE),
    Duration::from_secs(20 * MINUTE),
    Duration::from_secs(30 * MINUTE),
];

const RAN_DRY: [&str; 2] = [
    "input address stream exhausted",
    "no known way to resolve peers",
];

/// The add ended before any peer handed over the torrent's metadata.
#[derive(Debug)]
pub(super) struct Unresolved(pub String);

impl std::fmt::Display for Unresolved {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for Unresolved {}

/// A magnet's add found no metadata and is tried again later, which the text
/// says for the queue to show. The download has not failed.
#[derive(Debug)]
pub struct LookingAgain(String);

impl std::fmt::Display for LookingAgain {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        f.write_str(&self.0)
    }
}

impl std::error::Error for LookingAgain {}

/// Whether rqbit ended an add because the peers it was given ran out.
pub(super) fn ran_dry(said: &str) -> bool {
    RAN_DRY.iter().any(|marker| said.contains(marker))
}

struct Waiting {
    tries: usize,
    until: Instant,
}

enum Next {
    After { wait: Duration, tries: usize },
    GiveUp { tries: usize },
}

pub(super) struct Retries {
    waits: &'static [Duration],
    links: Mutex<HashMap<String, Waiting>>,
}

impl Retries {
    pub(super) fn new(waits: &'static [Duration]) -> Self {
        Self {
            waits,
            links: Mutex::new(HashMap::new()),
        }
    }

    fn links(&self) -> MutexGuard<'_, HashMap<String, Waiting>> {
        self.links.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// The turn of this link's next try, or `None` while it waits for it.
    pub(super) fn due(&self, link: &str) -> Option<usize> {
        match self.links().get(link) {
            None => Some(0),
            Some(waiting) if Instant::now() >= waiting.until => Some(waiting.tries),
            Some(_) => None,
        }
    }

    fn ran_dry(&self, link: &str) -> Next {
        let mut links = self.links();
        let tries = links.get(link).map_or(0, |waiting| waiting.tries) + 1;
        let Some(&wait) = self.waits.get(tries - 1) else {
            links.remove(link);
            return Next::GiveUp { tries };
        };
        let until = Instant::now() + wait;
        links.insert(link.to_string(), Waiting { tries, until });
        Next::After { wait, tries }
    }

    pub(super) fn forget(&self, link: &str) {
        self.links().remove(link);
    }
}

/// What the add of `link` comes to once an answer is in: a try that found no
/// metadata becomes [`LookingAgain`] until the tries are spent.
pub(super) fn settle(engine: &RqbitEngine, link: &str, answer: Result<String>) -> Result<String> {
    match answer {
        Err(error) if error.is::<Unresolved>() => {
            tracing::info!(cause = %format!("{error:#}"), "no peer handed over a magnet's metadata");
            Err(after_a_dry_try(engine, link))
        }
        Err(error) if error.is::<StillAdding>() => Err(error),
        answer => {
            engine.retries.forget(link);
            answer
        }
    }
}

fn after_a_dry_try(engine: &RqbitEngine, link: &str) -> anyhow::Error {
    let found = found_by(engine.is_sealed());
    match engine.retries.ran_dry(link) {
        Next::After { wait, tries } => LookingAgain(format!(
            "{found} had this torrent's metadata yet; looking again in {} min (try {} of {})",
            wait.as_secs().div_ceil(MINUTE),
            tries + 1,
            engine.retries.waits.len() + 1,
        ))
        .into(),
        Next::GiveUp { tries } if engine.is_sealed() => anyhow::anyhow!(
            "{found} had this torrent's metadata after {tries} tries. Behind the VPN only \
             trackers reached over TCP find peers, since DHT and UDP would show this server's \
             own address: add its .torrent file, or a magnet with an HTTP tracker"
        ),
        Next::GiveUp { tries } => {
            anyhow::anyhow!("{found} had this torrent's metadata after {tries} tries")
        }
    }
}

fn found_by(sealed: bool) -> &'static str {
    if sealed {
        "no peer reached through the VPN"
    } else {
        "no peer"
    }
}

#[cfg(test)]
mod tests;
