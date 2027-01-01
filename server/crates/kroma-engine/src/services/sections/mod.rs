//! The home-screen section generator: the viewer's taste, the catalogue and
//! the moment (date, daypart) into an ordered, de-duplicated list of
//! [`Section`]s. The client renders the result generically, so all the "what
//! rows, in what order" logic lives here.

mod adapt;
mod arranged;
mod board;
mod browse;
mod clock;
mod cache;
mod context;
mod contributed;
pub mod curate;
pub mod featured;
pub mod generate;
mod language_name;
mod localized;
mod math;
mod memo;
mod page;
mod rows;
mod served;
mod shelves;
mod shown;
mod strips;
pub mod taste;
mod themed;
mod themes;
mod warm;
pub mod world;
mod worn;

pub use cache::VectorCache;
pub use adapt::{adapt, Accepts};
pub use arranged::{ArrangedHome, HOME_ROWS_KEY, ROW_KINDS};
pub use browse::{Browse, BrowseSort};
pub use clock::Clocks;
pub use memo::{bands, for_you, hero, home, keep_homes_ahead, HomeMemo, SAID_KEY};
pub use served::Served;
pub use shown::note_shown;
pub use warm::{embed_phrases, recent_viewers, warm_up, warm_up_again};

use std::sync::Arc;

use kroma_primitives::now_secs;

use crate::db::{self, Pool};
use crate::i18n;
use crate::model::Section;
use crate::services::reco::{Catalog, Viewer};
use crate::state::SharedState;

use crate::services::settings;
use board::Board;
use context::Context;

/// The sections one viewer asks for across a browse page: whose, in which
/// language, over which page in which order, on which of their days.
#[derive(Debug, Clone, Copy)]
pub struct BandAsk<'a> {
    pub user_id: &'a str,
    pub locale: &'a str,
    pub browse: Browse,
    pub sort: BrowseSort,
    /// Days since the epoch where the viewer is: what is picked turns at their
    /// midnight.
    pub day: i64,
}

struct Grounds {
    ctx: Context,
    catalog: Arc<Catalog>,
    viewer: Viewer,
}

impl Grounds {
    fn read(state: &SharedState, pool: &Pool, user_id: &str) -> Self {
        let _ = state.vectors.refresh_if_stale(pool);
        let now = now_secs();
        let thresholds = settings::watch_thresholds(&state.settings);
        let ctx = Context::build(pool, (user_id, state.home.clocks.at(user_id, now)), thresholds);
        let catalog = state.home.catalog.get(state, pool);
        let viewer = Viewer::read(state, pool, &catalog, user_id, now);
        Self { ctx, catalog, viewer }
    }

    fn board<'a>(&'a self, state: &'a SharedState, pool: &'a Pool, locale: &'a str) -> Board<'a> {
        Board::new(state, pool, locale, &self.catalog, &self.viewer, &self.ctx)
    }
}

/// Build the ordered, de-duplicated home for one user. Infallible: any step that
/// fails (or comes up thin) simply contributes no section.
#[tracing::instrument(level = "trace", skip_all)]
pub fn build_home(state: &SharedState, pool: &Pool, locale: &str, user_id: &str) -> Vec<Section> {
    let grounds = Grounds::read(state, pool, user_id);
    let board = grounds.board(state, pool, locale);
    page::compose(&board, &ArrangedHome::read(&state.settings))
}

/// The sections laid across the films or the series grid for one viewer, in
/// the order the page lays them. Empty when nothing of that kind is worth it.
#[tracing::instrument(level = "trace", skip_all)]
pub fn build_bands(state: &SharedState, pool: &Pool, ask: BandAsk) -> Vec<Section> {
    let grounds = Grounds::read(state, pool, ask.user_id);
    let board = grounds.board(state, pool, ask.locale);
    page::laid(&board, board.bands(ask.browse, ask.sort, ask.day))
}

/// The rows the home of `viewer` would have laid under its first ones at the
/// moment they stand at, each its kind and the titles at its head.
#[tracing::instrument(level = "trace", skip_all)]
pub fn past_home(state: &SharedState, catalog: &Catalog, viewer: &Viewer) -> Vec<(String, Vec<String>)> {
    let arrived_since = catalog.titles.iter().filter(|title| title.facts.added_at > viewer.now);
    let ctx = Context::at(
        state.home.clocks.at(&viewer.user_id, viewer.now),
        arrived_since.map(|title| title.facts.id.clone()).collect(),
    );
    page::past(&Board::new(state, &state.db, i18n::DEFAULT_LOCALE, catalog, viewer, &ctx))
}

// Logs before falling back to empty: swallowing the error made a broken query
// indistinguishable from "nobody watched anything", and a missing SQLite `POW()`
// silently emptied the Trending row on every request.
fn trending_ids(pool: &Pool, n: usize) -> Vec<String> {
    db::trending_ids(pool, n).unwrap_or_else(|e| {
        tracing::warn!(target: "sections", error = %e, "trending query failed; falling back to no trending items");
        Vec::new()
    })
}

fn curated_rows(
    pool: &Pool,
    locale: &str,
    (max, day): (usize, i64),
) -> Vec<(String, String, Option<String>, Vec<String>)> {
    let all = db::get_curated(pool).unwrap_or_default();
    if all.is_empty() {
        return Vec::new();
    }
    all.iter()
        .cycle()
        .skip(day.max(0) as usize % all.len())
        .take(max.min(all.len()))
        .map(|row| {
            let title = i18n::pick(&row.titles, locale).unwrap_or(&row.key).clone();
            let reason = i18n::pick(&row.reasons, locale).cloned();
            (row.key.clone(), title, reason, row.item_ids.clone())
        })
        .collect()
}

#[cfg(test)]
mod browse_tests;
#[cfg(test)]
mod clock_tests;
#[cfg(test)]
mod collection_tests;
#[cfg(test)]
mod contributed_tests;
#[cfg(test)]
mod fixtures;
#[cfg(test)]
mod leads_tests;
#[cfg(test)]
mod order_tests;
#[cfg(test)]
mod rows_tests;
#[cfg(test)]
mod shelves_tests;
#[cfg(test)]
mod strips_tests;
#[cfg(test)]
mod tests;
#[cfg(test)]
mod themed_tests;
#[cfg(test)]
mod trending_tests;
