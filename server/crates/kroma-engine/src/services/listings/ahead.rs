//! The listings read before anyone asks: at a start in each language the
//! viewers seen lately read in, and again once the tables they are read from
//! settle after a write.

use std::collections::BTreeSet;
use std::time::Duration;

use anyhow::Result;
use tokio::task::JoinHandle;

use crate::i18n;
use crate::services::sections;
use crate::services::settle::{self, Follow};
use crate::state::SharedState;

const QUIET: Duration = Duration::from_secs(60);

/// Read every listing in each language the viewers seen in the last two days
/// read content in, in the background (job `listings.warm_up`), so the first
/// visit after a start finds it held. Returns the read it started.
pub fn warm_listings(state: SharedState) -> JoinHandle<()> {
    tokio::task::spawn_blocking(move || kroma_perf::job("listings.warm_up", || warm(&state)))
}

/// Watch the tables the listings are read from for as long as the server runs
/// and, once they have not moved for a minute after a write, read again every
/// listing asked for since the start (job `listings.ahead`).
pub fn keep_listings_ahead(state: SharedState) -> JoinHandle<()> {
    settle::after_settling(state, QUIET, FOLLOW)
}

const FOLLOW: Follow = Follow {
    job: "listings.ahead",
    version: |state| state.listings.generation(),
    pass: read_ahead,
};

fn warm(state: &SharedState) {
    let locales: BTreeSet<&'static str> = sections::recent_viewers(state)
        .into_iter()
        .map(|(_, locale)| i18n::content_locale(locale))
        .collect();
    warned(state.listings.read_in(&state.db, &locales));
}

fn read_ahead(state: &SharedState) {
    warned(state.listings.read_ahead(&state.db));
}

fn warned(read: Result<()>) {
    if let Err(e) = read {
        tracing::warn!(target: "listings", "the listings could not be read before a visit: {e:#}");
    }
}

#[cfg(test)]
mod tests;
