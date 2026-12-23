//! The element-centric pipeline view: the whole catalog with, per element, the
//! status of each treatment and an overall roll-up. Computed in bulk from cheap
//! set/map queries so it scales to thousands of items; no per-item disk stats.

mod filter;
mod ledgers;
mod rows;
mod status;
mod title;
mod treatments;

pub use filter::Filter;
pub use status::resolve_status;

use anyhow::Result;

use self::filter::page_of;
use self::ledgers::Ledgers;
use self::rows::element_rows;
use crate::db::pipeline::{raw_items, raw_shows};
use crate::model::PipelineElements;
use crate::state::SharedState;

/// Build the filtered, paginated element page + full-catalog counts.
pub fn list(state: &SharedState, f: &Filter) -> Result<PipelineElements> {
    let items = raw_items(&state.db)?;
    let shows = raw_shows(&state.db)?;
    let ledgers = Ledgers::load(&state.db)?;
    Ok(page_of(&element_rows(&items, &shows, &ledgers), f))
}

#[cfg(test)]
mod tests;
