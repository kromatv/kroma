//! What a search ranks higher for an account: the titles it saved, and those
//! it is in the middle of.

use std::collections::HashMap;
use std::sync::Arc;

use anyhow::Result;

use crate::db::{self, Pool};
use crate::services::pages::Watching;
use crate::services::watched::WatchedBy;

const IN_PROGRESS: f32 = 1.3;
const SAVED: f32 = 1.15;

/// A factor above 1.0 for each title, by id. A show's reaches its episodes.
pub type Favours = HashMap<String, f32>;

/// The [`Favours`] of each account, held until it saves a title or plays one.
pub struct Favoured(WatchedBy<Watching, Favours>);

impl Favoured {
    pub fn new(pool: &Pool) -> Self {
        Self(WatchedBy::new(pool, &favoured_from()))
    }

    pub fn by(&self, pool: &Pool, whose: &Watching) -> Result<Arc<Favours>> {
        self.0.get(pool, whose.clone(), |pool| read(pool, whose))
    }
}

fn favoured_from() -> Vec<&'static str> {
    [db::CONTINUED_FROM, &["my_list"]].concat()
}

fn read(pool: &Pool, whose: &Watching) -> Result<Favours> {
    let saved = db::list_my_list(pool, &whose.user_id)?;
    let started = db::continue_watching_ids(pool, &whose.user_id, whose.thresholds)?;
    let saved = saved.into_iter().map(|id| (id, SAVED));
    Ok(saved
        .chain(started.into_iter().map(|id| (id, IN_PROGRESS)))
        .collect())
}

#[cfg(test)]
mod tests;
