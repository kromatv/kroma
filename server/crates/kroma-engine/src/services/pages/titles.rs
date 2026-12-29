//! The titles somebody can pick up again, each held as the JSON it is sent in,
//! apart from where they left it.

use std::collections::HashMap;
use std::sync::{Arc, Mutex, PoisonError};

use anyhow::Result;
use serde_json::value::{to_raw_value, RawValue};

use crate::db::{self, LeftOn, Pool};
use crate::model::ContinueItem;
use crate::services::watched::WatchedBy;

type Title = Arc<RawValue>;
type ById = HashMap<String, Title>;

pub(super) struct Titles(WatchedBy<&'static str, Mutex<ById>>);

pub(super) fn read_from() -> Vec<&'static str> {
    [db::TITLES_TO_CONTINUE_FROM, db::localize::LOCALIZED_FROM].concat()
}

impl Titles {
    pub(super) fn new(pool: &Pool) -> Self {
        Self(WatchedBy::new(pool, &read_from()))
    }

    pub(super) fn of(
        &self,
        pool: &Pool,
        left: Vec<LeftOn>,
        locale: &'static str,
    ) -> Result<Vec<ContinueItem<Title>>> {
        let held = self.0.get(pool, locale, |_| Ok(Mutex::default()))?;
        let mut held = held.lock().unwrap_or_else(PoisonError::into_inner);
        let ids = left.iter().map(|one| one.item_id.as_str());
        let missing: Vec<&str> = ids.filter(|id| !held.contains_key(*id)).collect();
        held.extend(read(pool, &missing, locale)?);
        let titled = left.into_iter().filter_map(|one| {
            let title = held.get(&one.item_id)?.clone();
            Some(one.with(title))
        });
        Ok(titled.collect())
    }
}

fn read(pool: &Pool, ids: &[&str], locale: &'static str) -> Result<ById> {
    if ids.is_empty() {
        return Ok(ById::new());
    }
    let mut items = db::titles_to_continue(pool, ids)?;
    db::localize::overlay_items(pool, &mut items, locale)?;
    let titled = items
        .iter()
        .map(|item| Ok((item.id.clone(), Arc::from(to_raw_value(item)?))));
    titled.collect()
}
