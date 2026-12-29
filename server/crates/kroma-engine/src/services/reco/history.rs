//! What each account did with the titles of the library. What was played is held
//! in memory until somebody plays something more.

use std::collections::{HashMap, HashSet};

use anyhow::Result;

use crate::db::{self, Engagement, Pool};
use crate::domain::playback::Reaction;
use crate::services::watched::WatchedBy;

/// An account's [`Engagement`] with each title it touched, by movie or show id.
pub type History = HashMap<String, Engagement>;

/// Whose history is asked for, and how much of a film counts as watched.
pub type Whose = (String, i64);

pub struct Histories(WatchedBy<Whose, History>);

impl Histories {
    pub fn new(pool: &Pool) -> Self {
        Self(WatchedBy::new(pool, db::TITLES_PLAYED_FROM))
    }

    pub fn of(&self, pool: &Pool, whose: &Whose) -> Result<History> {
        let (user, played_percent) = whose;
        let played = self.0.get(pool, whose.clone(), |pool| db::titles_played(pool, user, *played_percent))?;
        db::with_choices(pool, user, History::clone(&played))
    }
}

/// The titles of `history` that were played, if only their first minutes.
pub fn begun(history: &History) -> HashSet<String> {
    let played = |done: &Engagement| done.started > 0 || done.plays > 0;
    ids(history, played)
}

/// The titles of `history` the account said are not for it.
pub fn refused(history: &History) -> HashSet<String> {
    ids(history, |done| done.reaction == Some(Reaction::NotForMe))
}

fn ids(history: &History, which: impl Fn(&Engagement) -> bool) -> HashSet<String> {
    let kept = history.iter().filter(|(_, done)| which(done));
    kept.map(|(id, _)| id.clone()).collect()
}

#[cfg(test)]
mod tests;
