//! The listings read before anyone asks: at a start in each language the
//! viewers seen lately read in, and again once the tables they are read from
//! settle after a write.

use std::collections::BTreeSet;
use std::time::Duration;

use anyhow::Result;
use tokio::task::JoinHandle;

use super::ListedFor;
use crate::db;
use crate::i18n;
use crate::services::sections;
use crate::services::settle::{self, Follow};
use crate::services::viewer::Viewer;
use crate::state::SharedState;

const QUIET: Duration = Duration::from_secs(60);

/// Read every listing in each language the viewers seen in the last two days
/// read content in, and the film list each of them is sent, in the background
/// (job `listings.warm_up`), so the first visit after a start finds it held.
/// Returns the read it started.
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
    let viewers = sections::recent_viewers(state);
    let locales: BTreeSet<&'static str> = viewers
        .iter()
        .map(|(_, locale)| i18n::content_locale(locale))
        .collect();
    let lists = viewers
        .iter()
        .filter_map(|(user_id, locale)| list_of(state, user_id, i18n::content_locale(locale)))
        .collect();
    warned(state.listings.read_in(&state.db, &locales, &lists));
}

fn list_of(state: &SharedState, user_id: &str, locale: &'static str) -> Option<ListedFor> {
    let user = db::user_by_id(&state.db, user_id).ok()??;
    let viewer = Viewer::load(state, user).ok()?;
    ListedFor::of(&viewer, locale)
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
