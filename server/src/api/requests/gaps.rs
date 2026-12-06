//! The library-scan gaps of the missing feed, held to what the caller may see.

use axum::response::Response;

use crate::api::util::query;
use crate::api::visibility::{self, Table, Viewer};
use crate::db;
use crate::model::CalendarEntry;
use crate::state::SharedState;

const GAPS_LIMIT: usize = 500;

/// The shows with aired episodes not on disk that nobody requested (the
/// `library.missing` job fills these), kept to the shows `viewer` may see.
pub(super) async fn visible_gaps(
    state: &SharedState,
    viewer: &Viewer,
) -> Result<Vec<CalendarEntry>, Response> {
    let gaps = query(&state.db, |pool| {
        Ok(db::library_gaps_list(&*pool.get()?, GAPS_LIMIT)?)
    })
    .await?;
    let shows = gaps.iter().map(|(show_id, _)| show_id.clone()).collect();
    let seen = visibility::seen_among(state, viewer, (Table::Shows, shows)).await?;
    Ok(gaps
        .into_iter()
        .filter(|(show_id, _)| seen.contains(show_id))
        .map(|(_, entry)| entry)
        .collect())
}
