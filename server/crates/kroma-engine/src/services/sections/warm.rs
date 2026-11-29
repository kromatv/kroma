//! The first home after a start, built before anyone asks for it. Everything a
//! home reads is cold then (the embedder's model, the title vectors, the
//! catalogue, the pages SQLite reads), and the first viewer paid for all of it.
//! The phrases a home ranks titles against are embedded ahead of it too.

use tokio::task::JoinHandle;

use crate::db;
use crate::i18n;
use crate::state::SharedState;

use super::{generate, themes};

/// Build the home of the viewer seen last, in the background, so what every
/// home reads is warm by the time someone opens one. Call it once the installed
/// modules are up: the embedder loads its model on the first call it answers.
/// Returns the build it started.
pub fn warm_up(state: SharedState) -> JoinHandle<()> {
    tokio::task::spawn_blocking(move || kroma_perf::job("sections.warm_up", || warm(&state)))
}

fn warm(state: &SharedState) {
    let (user_id, language) = match db::last_viewer(&state.db) {
        Ok(Some(viewer)) => viewer,
        Ok(None) => return,
        Err(e) => {
            tracing::warn!(target: "sections", "the viewer seen last could not be read: {e:#}");
            return;
        }
    };
    embed_phrases(state);
    let locale = i18n::detect_locale(language.as_deref(), None);
    super::home(state, &state.db, locale, &user_id);
}

/// Embed now every phrase a home can rank titles against: the mood of each
/// theme and the query of each row a model named for a viewer, so a home finds
/// each one kept and waits on no embedder for it.
pub fn embed_phrases(state: &SharedState) {
    let dim = state.home.phrases.meta(state).dim;
    if dim == 0 {
        return;
    }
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
