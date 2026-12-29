//! What the pages of each viewer showed them, noted once a day: the ranking
//! learns from it what was offered and left alone, and the order of the rows
//! can be judged by what was then played.

use std::collections::HashMap;
use std::sync::{Mutex, PoisonError};

use tokio::task::JoinHandle;

use crate::db::{self, PageShown, Pool, RowHead};
use crate::model::Section;
use crate::services::jobs::now_ms;
use crate::state::SharedState;

use super::Browse;

const FOR_YOU: &str = "for-you";
pub(super) const HEAD: usize = 8;
const DAY_MS: i64 = 86_400_000;

type Page = (String, &'static str);
type Head = (i64, Vec<String>);

#[derive(Default)]
pub(super) struct Noted(Mutex<HashMap<Page, Head>>);

impl Noted {
    fn first_today(&self, (user_id, page): (&str, &'static str), (day, head): (i64, &[String])) -> bool {
        let mut noted = self.0.lock().unwrap_or_else(PoisonError::into_inner);
        let last = noted.entry((user_id.to_string(), page)).or_default();
        let known = last.0 == day && last.1 == head;
        *last = (day, head.to_vec());
        !known
    }
}

/// Notes in the background the rows of `sections`, the page `user_id` was just
/// served: the films or the series when `browse` names one, the home
/// otherwise, and the first titles of its For You row. `None` when it holds
/// nothing, or was noted for them today with the same For You.
pub fn note_shown(
    state: &SharedState,
    (user_id, browse): (&str, Option<Browse>),
    sections: &[Section],
) -> Option<JoinHandle<()>> {
    let head = head_of_for_you(sections);
    let day = now_ms().div_euclid(DAY_MS);
    let page = browse.map_or("home", Browse::name);
    let bare = sections.iter().all(|section| section.items.is_empty());
    if bare || !state.home.noted.first_today((user_id, page), (day, &head)) {
        return None;
    }
    let rows: Vec<RowHead> = sections.iter().filter(|section| !section.items.is_empty()).map(row_of).collect();
    let on = PageShown { user_id: user_id.to_string(), page: page.to_string(), day };
    let pool = state.db.clone();
    Some(tokio::task::spawn_blocking(move || {
        if let Err(e) = note(&pool, &on, (&head, &rows)) {
            tracing::warn!(target: "sections", "noting what a page showed failed: {e:#}");
        }
    }))
}

fn note(pool: &Pool, on: &PageShown, (head, rows): (&[String], &[RowHead])) -> anyhow::Result<()> {
    let for_you = db::ForYouHead { user_id: &on.user_id, day: on.day, title_ids: head };
    db::note_for_you_shown(pool, for_you)?;
    db::note_rows_shown(pool, on, rows)
}

fn row_of(section: &Section) -> RowHead {
    RowHead { section: section.id.clone(), titles: head_of(section) }
}

fn head_of_for_you(sections: &[Section]) -> Vec<String> {
    let row = sections.iter().find(|section| section.id == FOR_YOU);
    row.map(head_of).unwrap_or_default()
}

fn head_of(row: &Section) -> Vec<String> {
    row.items.iter().take(HEAD).map(|entry| entry.id().to_string()).collect()
}

#[cfg(test)]
mod tests;
