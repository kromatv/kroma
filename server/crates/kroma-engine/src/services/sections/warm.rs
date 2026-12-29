//! The first homes after a start, the films offered to each viewer, and the
//! sections across the films and the series pages, built before anyone asks for
//! them. Everything a home reads is cold then (the embedder's model, the title
//! vectors, the catalogue, the pages SQLite reads), and the first viewer paid
//! for all of it.
//! The phrases a home ranks titles against are embedded ahead of it too.

use kroma_module_host::service;
use kroma_primitives::now_secs;
use tokio::task::JoinHandle;

use crate::db;
use crate::i18n;
use crate::infra::or_warn::OrWarn as _;
use crate::services::home_rows::HomeRows;
use crate::state::SharedState;

use super::{generate, themes, BandAsk, Browse, BrowseSort};

const RECENT_FOR_SECS: i64 = 2 * 86_400;

/// Build the home of every viewer seen in the last two days, and of the one
/// seen last however long ago, in each language their devices ask in, with
/// the films offered to them and the sections of their films and series pages
/// in the order a page opens in, in the background, so what every home reads is
/// warm by the time someone opens one. The home of the viewer seen last comes
/// before the search index, which a theme reads the words of titles in, and is
/// built again with it. Call it once the sockets of the modules
/// are open and before they are up: a home asks none of them for what it was
/// told before the last start. Returns the build it started.
pub fn warm_up(state: SharedState) -> JoinHandle<()> {
    tokio::task::spawn_blocking(move || kroma_perf::job("sections.warm_up", || warm(&state)))
}

/// Builds the same again once the installed modules are up, when one of them
/// adds rows to a home or the embedder says something else of its vectors than
/// those homes were built with.
pub fn warm_up_again(state: SharedState) -> JoinHandle<()> {
    tokio::task::spawn_blocking(move || {
        let told = state.home.phrases.ask_again(&state);
        let added = service::<HomeRows>(state.as_ref()).is_some_and(|rows| rows.are_added());
        if told || added {
            kroma_perf::job("sections.warm_up", || warm(&state));
        }
    })
}

fn warm(state: &SharedState) {
    state.home.build_all_again_behind();
    let viewers = recent_viewers(state);
    let Some((seen_last, locale)) = viewers.first() else {
        return;
    };
    if !state.search.is_ready() {
        super::home(state, &state.db, locale, seen_last);
        read_the_search_index(state);
        state.home.build_all_again_behind();
    }
    embed_phrases(state);
    for (user_id, locale) in viewers {
        super::home(state, &state.db, locale, &user_id);
        super::for_you(state, &state.db, &user_id);
        warm_bands(state, &user_id, locale);
    }
}

fn read_the_search_index(state: &SharedState) {
    let read = state.search.ready(&state.db);
    read.or_warn("the homes carry no row told by the words of a title");
}

fn warm_bands(state: &SharedState, user_id: &str, locale: &str) {
    let day = state.home.clocks.day(user_id, now_secs());
    for browse in [Browse::Movies, Browse::Shows] {
        let sort = BrowseSort::default();
        super::bands(
            state,
            &state.db,
            BandAsk {
                user_id,
                locale,
                browse,
                sort,
                day,
            },
        );
    }
}

/// Every viewer seen in the last two days, and the one seen last however long
/// ago, once for each locale their devices ask in, the latest first.
pub fn recent_viewers(state: &SharedState) -> Vec<(String, &'static str)> {
    let since = kroma_primitives::iso8601_of_secs(now_secs() - RECENT_FOR_SECS);
    let viewers = db::recent_viewers(&state.db, &since).unwrap_or_else(|e| {
        tracing::warn!(target: "sections", "the viewers seen last could not be read: {e:#}");
        Vec::new()
    });
    viewers
        .into_iter()
        .map(|(user_id, language)| (user_id, i18n::detect_locale(language.as_deref(), None)))
        .collect()
}

/// Embed now every phrase a home can rank titles against: the mood of each
/// theme and the query of each row a model named for a viewer, so a home finds
/// each one kept and waits on no embedder for it.
pub fn embed_phrases(state: &SharedState) {
    let dim = state.home.phrases.meta(state).dim;
    for phrase in phrases(state) {
        state.home.phrases.vector(state, dim, &phrase);
    }
}

fn phrases(state: &SharedState) -> Vec<String> {
    let users = db::all_users_with_lang(&state.db).unwrap_or_else(|e| {
        tracing::warn!(target: "sections", "the viewers whose rows to embed could not be read: {e:#}");
        Vec::new()
    });
    let moods = themes::BANK
        .iter()
        .filter_map(|theme| theme.vibe)
        .map(str::to_string);
    let rows = users
        .iter()
        .flat_map(|(user_id, _)| generate::shown(&state.db, user_id))
        .map(|row| row.query);
    moods.chain(rows).collect()
}

#[cfg(test)]
mod tests;
