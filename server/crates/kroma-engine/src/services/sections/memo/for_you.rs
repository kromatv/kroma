//! The films "For You" offers each viewer, remembered as their home is.

use std::collections::HashSet;
use std::sync::Arc;

use kroma_primitives::now_secs;

use crate::db::Pool;
use crate::i18n::DEFAULT_LOCALE;
use crate::infra::or_warn::OrWarn as _;
use crate::services::reco::rank::spread;
use crate::services::reco::Viewer;
use crate::state::SharedState;

use super::{remember, Key, Recipe};

const ROW_LEN: usize = 30;

/// The ids of the films `user_id` has not touched, ranked as their home ranks
/// them and reused like [`super::home`]. No film is never remembered, so a
/// catalogue that comes up is seen at once.
#[tracing::instrument(level = "trace", skip_all, name = "for_you_memo")]
pub fn for_you(state: &SharedState, pool: &Pool, user_id: &str) -> Arc<Vec<String>> {
    let recipe = Recipe::new(
        |memo| &memo.for_you,
        Key::new(user_id, DEFAULT_LOCALE),
        |state, pool, key| {
            let films = ranked(state, pool, &key.user_id);
            (!films.is_empty()).then(|| Arc::new(films))
        },
    );
    remember(state, pool, recipe).unwrap_or_default()
}

fn ranked(state: &SharedState, pool: &Pool, user_id: &str) -> Vec<String> {
    state.vectors.refresh_if_stale(pool).or_warn("the title vectors could not be read");
    let catalog = state.home.catalog.get(state, pool);
    let viewer = Viewer::read(state, pool, &catalog, user_id, now_secs());
    let films = catalog.titles.iter().filter(|title| !title.facts.show);
    let mut ranked = viewer.rank(films.filter(|title| !viewer.taste.seen.contains(&title.facts.id)));
    let mut offered: HashSet<u64> = HashSet::new();
    ranked.retain(|film| film.title.facts.tmdb_id.is_none_or(|id| offered.insert(id)));
    spread(&ranked, ROW_LEN).into_iter().map(|title| title.facts.id.clone()).collect()
}

#[cfg(test)]
impl super::HomeMemo {
    pub(in crate::services::sections) fn films_held(&self, user_id: &str) -> Option<Arc<Vec<String>>> {
        let held = self.for_you.held.lock().unwrap();
        held.get(&Key::new(user_id, DEFAULT_LOCALE)).map(|films| Arc::clone(&films.value))
    }
}

#[cfg(test)]
mod tests;
