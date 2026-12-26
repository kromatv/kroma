use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use anyhow::Result;
use serde::{Deserialize, Serialize};

use crate::db::{self, Engagement, Pool};
use crate::state::SharedState;

use super::super::catalog::{Catalog, Title};
use super::super::order::RowOrder;
use super::super::rank::Scored;
use super::super::taste::Taste;
use super::super::Viewer;
use super::{asked_before, shown_before, Habits, Model, Sight};

/// What the server learnt that does better than what is written by hand, each
/// part `None` while it does not.
#[derive(Debug, Clone, Default, PartialEq, Serialize, Deserialize)]
pub struct Lessons {
    /// How the home ranks titles.
    pub titles: Option<Arc<Model>>,
    /// How a page orders its rows.
    pub rows: Option<Arc<RowOrder>>,
}

impl Lessons {
    /// The lessons `json` holds, none of what this version cannot read.
    fn read(json: &str) -> Self {
        let mut lessons: Self = serde_json::from_str(json).unwrap_or_default();
        lessons.titles = lessons.titles.filter(|model| model.weighs_what_is_read());
        lessons
    }
}

/// What was learnt last, read once and kept until more is learnt.
#[derive(Default)]
pub struct LearntMemo(Mutex<Option<Lessons>>);

impl LearntMemo {
    pub fn get(&self, pool: &Pool) -> Lessons {
        let mut held = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        held.get_or_insert_with(|| {
            let kept = db::learnt_ranking(pool).unwrap_or_else(|e| {
                tracing::warn!(target: "reco", "reading what was learnt failed: {e:#}");
                None
            });
            kept.map(|json| Lessons::read(&json)).unwrap_or_default()
        })
        .clone()
    }

    /// Follows `lessons` from now on, learnt at `at` (Unix seconds).
    pub fn keep(&self, pool: &Pool, (lessons, at): (Lessons, i64)) -> Result<()> {
        db::keep_learnt_ranking(pool, Some(&serde_json::to_string(&lessons)?), at)?;
        *self.0.lock().unwrap_or_else(PoisonError::into_inner) = Some(lessons);
        Ok(())
    }
}

/// One viewer as the learnt ranking reads them.
pub struct Learnt {
    model: Arc<Model>,
    catalog: Arc<Catalog>,
    taste: Taste,
    habits: Habits,
    asked: HashMap<String, bool>,
    shown: HashMap<String, u32>,
}

impl Learnt {
    /// `None` while the home ranks with its own weights.
    #[tracing::instrument(level = "trace", skip_all, name = "Learnt::read")]
    pub fn read(
        state: &SharedState,
        pool: &Pool,
        (user_id, history, now): (&str, &HashMap<String, Engagement>, i64),
    ) -> Option<Self> {
        let model = state.home.learnt.get(pool).titles?;
        let catalog = state.home.catalog.beside(state, pool);
        let asked = db::asked(pool).unwrap_or_default();
        let shown = db::for_you_shown_to(pool, user_id).unwrap_or_default();
        Some(Self {
            model,
            taste: Taste::read(&catalog, history, now),
            habits: Habits::read(&catalog, history, now),
            asked: asked_before(&catalog, &asked, (user_id, now)),
            shown: shown_before(&shown, (user_id, now)),
            catalog,
        })
    }

    /// `pool` scored for `viewer`, the best first.
    pub fn rank<'a>(&self, viewer: &Viewer, pool: Vec<&'a Title>) -> Vec<Scored<'a>> {
        let sight = Sight {
            taste: &self.taste,
            habits: &self.habits,
            vectors: &viewer.vectors,
            household: &viewer.kin,
            trending: &viewer.trending,
            asked: &self.asked,
            shown: &self.shown,
            now: viewer.now,
        };
        let read: Vec<&Title> = pool
            .iter()
            .map(|title| self.catalog.get(&title.facts.id).unwrap_or(title))
            .collect();
        let whose = (viewer.user_id.as_str(), viewer.salt);
        self.model.rank(whose, (&pool, &sight.read(&read)))
    }
}

#[cfg(test)]
mod tests;
