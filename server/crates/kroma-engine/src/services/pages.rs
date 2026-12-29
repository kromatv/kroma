//! The lists an account opens the app on, each held as the JSON it is sent in
//! until a table it was read from is written.

use std::sync::Arc;

use anyhow::Result;

use crate::db::{self, Pool};
use crate::domain::WatchThresholds;
use crate::model::{ContinueItem, ProgressEntry, Show, ShowCard};
use crate::services::sent_json::SentJson;
use crate::services::settings;
use crate::services::viewer::Viewer;
use crate::services::watched::WatchedBy;
use crate::state::SharedState;

mod titles;

use titles::Titles;

/// Whose positions a list is read from, and past what a title counts as begun
/// and as seen.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct Watching {
    pub user_id: String,
    pub thresholds: WatchThresholds,
}

impl Watching {
    pub fn of(state: &SharedState, viewer: &Viewer) -> Self {
        Self {
            user_id: viewer.user.id.clone(),
            thresholds: settings::watch_thresholds(&state.settings),
        }
    }

    pub fn read_in(self, locale: &'static str) -> PageOf {
        PageOf { whose: self, locale }
    }
}

/// Whose list it is, and the language its titles are in.
#[derive(Debug, Clone, PartialEq, Eq, Hash)]
pub struct PageOf {
    pub whose: Watching,
    pub locale: &'static str,
}

/// The lists held for each account nothing is kept from. What a grant or a
/// ceiling narrows is read again for each request instead.
pub struct Pages {
    continuing: WatchedBy<PageOf, SentJson>,
    titles: Titles,
    positions: WatchedBy<Watching, SentJson>,
    series: WatchedBy<PageOf, SentJson>,
}

impl Pages {
    pub fn new(pool: &Pool) -> Self {
        Self {
            continuing: WatchedBy::new(pool, &continued_from()),
            titles: Titles::new(pool),
            positions: WatchedBy::new(pool, db::POSITIONS_FROM),
            series: WatchedBy::new(pool, &series_from()),
        }
    }

    /// [`continuing`] as `GET /api/continue` sends it. A position saved since
    /// has the positions read again, and no title.
    pub fn continuing(&self, pool: &Pool, page: &PageOf) -> Result<Arc<SentJson>> {
        self.continuing.get(pool, page.clone(), |pool| {
            let left = left(pool, &page.whose)?;
            SentJson::soon_made_again(&self.titles.of(pool, left, page.locale)?)
        })
    }

    /// [`db::list_progress`] as `GET /api/progress` sends it.
    pub fn positions(&self, pool: &Pool, whose: &Watching) -> Result<Arc<SentJson>> {
        self.positions
            .get(pool, whose.clone(), |pool| SentJson::soon_made_again(&positions(pool, whose)?))
    }

    /// Every series as `GET /api/shows?view=card` sends it.
    pub fn series(&self, state: &SharedState, page: &PageOf) -> Result<Arc<SentJson>> {
        self.series.get(&state.db, page.clone(), |_| {
            let shows = series(state, page, None)?;
            SentJson::of(&series_cards(state, shows)?)
        })
    }
}

fn continued_from() -> Vec<&'static str> {
    [db::LEFT_FROM, &titles::read_from()].concat()
}

fn series_from() -> Vec<&'static str> {
    [
        db::LISTED_SHOWS_FROM,
        db::SHOW_LANGUAGES_FROM,
        db::SHOW_PROGRESS_FROM,
        db::localize::LOCALIZED_FROM,
    ]
    .concat()
}

/// What the account can pick up again, newest first.
pub fn continuing(pool: &Pool, page: &PageOf) -> Result<Vec<ContinueItem>> {
    let mut rows = db::continue_watching(pool, &page.whose.user_id, page.whose.thresholds)?;
    let items = rows.iter_mut().map(|row| &mut row.item);
    db::localize::overlay_each(pool, items, page.locale)?;
    Ok(rows)
}

fn left(pool: &Pool, whose: &Watching) -> Result<Vec<db::LeftOn>> {
    db::left_to_continue(pool, &whose.user_id, whose.thresholds)
}

/// Every position the account left a title at.
pub fn positions(pool: &Pool, whose: &Watching) -> Result<Vec<ProgressEntry>> {
    db::list_progress(pool, &whose.user_id, whose.thresholds)
}

/// The series of `library`, or all of them, with how far the account is
/// through each.
pub fn series(state: &SharedState, page: &PageOf, library: Option<&str>) -> Result<Vec<Show>> {
    let mut shows = state.listings.shows(&state.db, library, page.locale)?;
    let through = db::show_progress(&state.db, &page.whose.user_id, page.whose.thresholds)?;
    for show in &mut shows {
        show.progress = through.get(&show.id).copied();
    }
    Ok(shows)
}

/// `shows` as the Series grid draws them, with the languages their episodes are
/// heard and read in.
pub fn series_cards(state: &SharedState, shows: Vec<Show>) -> Result<Vec<ShowCard>> {
    let languages = state.listings.show_languages(&state.db)?;
    let card = |show: Show| {
        let spoken = languages.get(&show.id).cloned().unwrap_or_default();
        ShowCard::new(show, spoken)
    };
    Ok(shows.into_iter().map(card).collect())
}

#[cfg(test)]
mod tests;
