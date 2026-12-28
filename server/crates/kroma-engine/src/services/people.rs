//! Every credit on a movie or a show, read before anyone opens a person's
//! page: at a start once the listings are read, and again once the tables the
//! credits are read from settle after a write.

use std::time::Duration;

use tokio::task::JoinHandle;

use crate::db;
use crate::services::settle::{self, Follow};
use crate::services::watched::warn_unread;
use crate::state::SharedState;

const QUIET: Duration = Duration::from_secs(5);

/// Read every credit in the background once `before` is done (job
/// `people.warm_up`), so the first person page after a start finds them held.
pub fn warm_credits_after(state: SharedState, before: JoinHandle<()>) -> JoinHandle<()> {
    tokio::spawn(async move {
        let _ = before.await;
        let read = move || kroma_perf::job("people.warm_up", || warm(&state));
        let _ = tokio::task::spawn_blocking(read).await;
    })
}

/// Watch the tables the credits are read from for as long as the server runs
/// and, once they have not moved for five seconds after a write, read the
/// credits again if they were read since the start (job `people.ahead`).
pub fn keep_credits_ahead(state: SharedState) -> JoinHandle<()> {
    settle::after_settling(state, QUIET, FOLLOW)
}

const FOLLOW: Follow = Follow {
    job: "people.ahead",
    version: |state| state.people.generation(),
    pass: read_ahead,
};

fn warm(state: &SharedState) {
    let read = state.people.get(&state.db, db::Credits::read).map(drop);
    warn_unread("the credits", read);
}

fn read_ahead(state: &SharedState) {
    let read = state.people.read_ahead(&state.db, db::Credits::read);
    warn_unread("the credits", read);
}

#[cfg(test)]
mod tests;
