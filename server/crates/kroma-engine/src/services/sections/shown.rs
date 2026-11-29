//! The head of the For You row each viewer was served, noted once a day for
//! the same titles, so the ranking can learn what it showed and was left alone.

use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};

use tokio::task::JoinHandle;

use crate::db;
use crate::model::Section;
use crate::services::jobs::now_ms;
use crate::state::SharedState;

const FOR_YOU: &str = "for-you";
const HEAD: usize = 8;
const DAY_MS: i64 = 86_400_000;

#[derive(Default)]
pub(super) struct Noted(Mutex<HashMap<String, (i64, Vec<String>)>>);

impl Noted {
    fn first_today(&self, user_id: &str, day: i64, head: &[String]) -> bool {
        let mut noted = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        if noted.get(user_id).is_some_and(|(at, ids)| *at == day && ids == head) {
            return false;
        }
        noted.insert(user_id.to_string(), (day, head.to_vec()));
        true
    }
}

/// Notes in the background the first titles of the For You row in
/// `sections`, the home `user_id` was just served. `None` when there is no
/// such row, or the same titles were noted for them today.
pub fn note_shown(state: &SharedState, user_id: &str, sections: &[Section]) -> Option<JoinHandle<()>> {
    let head = head_of_for_you(sections)?;
    let day = now_ms().div_euclid(DAY_MS);
    if !state.home.noted.first_today(user_id, day, &head) {
        return None;
    }
    let pool = state.db.clone();
    let user_id = user_id.to_string();
    Some(tokio::task::spawn_blocking(move || {
        let noted = db::ForYouHead { user_id: &user_id, day, title_ids: &head };
        if let Err(e) = db::note_for_you_shown(&pool, noted) {
            tracing::warn!(target: "sections", "noting what For You showed failed: {e:#}");
        }
    }))
}

fn head_of_for_you(sections: &[Section]) -> Option<Vec<String>> {
    let row = sections.iter().find(|section| section.id == FOR_YOU)?;
    let head: Vec<String> = row.items.iter().take(HEAD).map(|entry| entry.id().to_string()).collect();
    (!head.is_empty()).then_some(head)
}

#[cfg(test)]
mod tests;
