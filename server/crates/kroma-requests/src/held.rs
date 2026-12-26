//! What the database holds of a request or of a title, one connection a read.

use std::collections::HashMap;

use anyhow::{anyhow, Result};

use kroma_module_host::HostStorage;

use crate::db::{self, WantedRow};
use crate::model::{MediaRequest, MonitoredTitle, RequestKind};

pub(crate) fn request<S: HostStorage>(state: &S, id: &str) -> Result<MediaRequest> {
    find_request(state, id)?.ok_or_else(|| anyhow!("request not found"))
}

pub(crate) fn find_request<S: HostStorage>(state: &S, id: &str) -> Result<Option<MediaRequest>> {
    let conn = state.db().get()?;
    Ok(db::get_request(&conn, id)?)
}

pub(crate) fn request_rows<S: HostStorage>(state: &S, id: &str) -> Result<Vec<WantedRow>> {
    let conn = state.db().get()?;
    Ok(db::wanted_for_request(&conn, id)?)
}

pub(crate) fn monitored<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
) -> Result<Option<MonitoredTitle>> {
    let conn = state.db().get()?;
    Ok(db::get_monitored(&conn, kind, tmdb_id)?)
}

pub(crate) fn title_rows<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
) -> Result<Vec<WantedRow>> {
    let conn = state.db().get()?;
    Ok(db::wanted_for_title(&conn, kind, tmdb_id)?)
}

/// The rows of a title that no open request still waits for.
pub(crate) fn free_rows<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
) -> Result<Vec<WantedRow>> {
    let conn = state.db().get()?;
    let mut rows = db::wanted_for_title(&conn, kind, tmdb_id)?;
    let held_open = db::rows_held_by_requests(&conn, &rows)?;
    rows.retain(|row| !held_open.contains(&row.id));
    Ok(rows)
}

pub(crate) type Unit = (Option<u32>, Option<u32>);

/// Rows by season and episode rather than by id, which an older version made
/// in another way.
pub(crate) fn by_unit(rows: &[WantedRow]) -> HashMap<Unit, &WantedRow> {
    rows.iter()
        .map(|row| ((row.season, row.episode), row))
        .collect()
}
