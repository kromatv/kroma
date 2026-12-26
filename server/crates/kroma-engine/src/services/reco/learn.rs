//! A ranking learnt from what viewers chose. Every title a viewer went on to
//! finish is one choice, made out of everything the library held that day, and
//! the ranking is the weighing of [`Signal`]s under which those choices were
//! the likeliest. It starts from the home's own weights and only leaves them
//! as far as the choices say, first for everybody, then for each viewer.

use std::collections::HashMap;

use crate::db::{Asked, ForYouShown};

use super::catalog::Catalog;

pub mod choice;
mod habits;
mod model;
mod served;
mod sight;
mod signal;

pub use habits::Habits;
pub use model::{Lesson, Model};
pub use served::{Learnt, LearntMemo, Lessons};
pub use sight::Sight;
pub use signal::{Reading, Signal, SIGNALS};

const DAY: i64 = 86_400;

/// A title a viewer took among the ones they left that day.
pub type Choice = choice::Choice<{ SIGNALS.len() }>;

/// The library's titles anybody asked for before `cutoff`, `true` for the ones
/// `viewer` asked for.
pub fn asked_before(
    catalog: &Catalog,
    asked: &[Asked],
    (viewer, cutoff): (&str, i64),
) -> HashMap<String, bool> {
    let mut titles = HashMap::new();
    for request in asked.iter().filter(|request| request.at < cutoff) {
        if let Some(title) = catalog.by_provider(request.show, request.tmdb_id) {
            *titles.entry(title.facts.id.clone()).or_default() |= request.user_id == viewer;
        }
    }
    titles
}

/// On how many days before the one `now` falls on For You showed `viewer` each
/// title.
pub fn shown_before(shown: &[ForYouShown], (viewer, now): (&str, i64)) -> HashMap<String, u32> {
    let today = now.div_euclid(DAY);
    let mut counted = HashMap::new();
    for row in shown
        .iter()
        .filter(|row| row.user_id == viewer && row.day < today)
    {
        *counted.entry(row.title_id.clone()).or_default() += 1;
    }
    counted
}

#[cfg(test)]
mod tests;
