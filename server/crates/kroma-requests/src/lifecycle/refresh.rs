use anyhow::{Context, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::held;
use crate::model::{MediaRequest, RequestKind, RequestStatus};
use crate::tmdb::discover::DiscoverRawDetail;

use super::today_ymd;
use super::wanted::build_wanted_rows_from;
use crate::monitoring::{fetch_detail, is_open, SwitchedOff};

#[cfg(test)]
mod tests;

const REFRESH_MIN_INTERVAL_MS: i64 = 3 * 60 * 60 * 1000;

fn is_ended(air_status: Option<&str>) -> bool {
    matches!(air_status, Some("Ended") | Some("Canceled"))
}

fn needs_refresh(req: &MediaRequest, now: i64) -> bool {
    if matches!(req.status, RequestStatus::Denied | RequestStatus::Failed) {
        return false;
    }
    if let Some(ts) = req.last_refresh_at {
        if now - ts < REFRESH_MIN_INTERVAL_MS {
            return false;
        }
    }
    match req.kind {
        RequestKind::Movie => req.status != RequestStatus::Available,
        RequestKind::Show => !is_ended(req.air_status.as_deref()),
    }
}

/// Re-fetch every refreshable request from TMDB: additively extend its wanted
/// ledger, backfill air dates, and store the airing signals. An episode that
/// aired since the last pass is put back at the front of the search queue and
/// the search job is kicked, so a weekly show is looked for the day it airs
/// rather than whenever the cron next comes round.
pub fn refresh_pass<S: HostStorage>(state: &S) -> Result<usize> {
    let conn = state.db().get()?;
    let mut due = db::list_requests(&conn, None)?;
    drop(conn);
    let now = now_ms();
    due.retain(|req| needs_refresh(req, now));
    let refreshed = refresh_each(state, due, |req| {
        refresh_one(state, &req).with_context(|| format!("request {}", req.id))
    })?;
    Ok(refreshed + crate::monitoring::refresh_pass(state)?)
}

/// Runs `refresh` on each of `due`, which answers the rows it made searchable;
/// those go first in line and the search is woken. One that fails is left to
/// the next pass. Answers how many were refreshed.
pub(crate) fn refresh_each<S: HostStorage, T>(
    state: &S,
    due: Vec<T>,
    refresh: impl Fn(T) -> Result<Vec<String>>,
) -> Result<usize> {
    let mut refreshed = 0;
    let mut newly_aired = Vec::new();
    for item in due {
        match refresh(item) {
            Ok(aired) => {
                newly_aired.extend(aired);
                refreshed += 1;
            }
            Err(e) => tracing::warn!(target: "requests", "refresh failed: {e:#}"),
        }
    }
    if !newly_aired.is_empty() {
        db::reset_wanted_search(state.db(), &newly_aired, now_ms())?;
        tracing::info!(target: "requests", count = newly_aired.len(), "newly aired, searching now");
        state.trigger_job("acquisition.search", "episode-aired");
    }
    Ok(refreshed)
}

fn refresh_one<S: HostStorage>(state: &S, req: &MediaRequest) -> Result<Vec<String>> {
    let detail = fetch_detail(state, req.kind, req.tmdb_id)?;
    let newly_aired = refresh_wanted(state, req, &detail)?;
    let next_air_date = next_air_date(&detail, &today_ymd());
    let air_status = detail.status.as_deref();
    db::set_request_air(state.db(), &req.id, air_status, next_air_date, now_ms())?;
    Ok(newly_aired)
}

fn next_air_date<'a>(detail: &'a DiscoverRawDetail, today: &str) -> Option<&'a str> {
    match detail.kind {
        RequestKind::Show => detail.next_air.as_ref().map(|(date, _, _)| date.as_str()),
        RequestKind::Movie => detail
            .available_date
            .as_deref()
            .filter(|date| *date > today),
    }
}

// Adds rows and air dates, never deletes or changes a status. Answers the rows that became
// searchable. An empty ledger stays empty, or a search would grab before the request is approved.
// A settled one is not extended, and an open one leaves out what a person switched off.
fn refresh_wanted<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    detail: &DiscoverRawDetail,
) -> Result<Vec<String>> {
    let rows = held::request_rows(state, &req.id)?;
    if rows.is_empty() || !is_open(req.status) {
        return Ok(Vec::new());
    }
    let today = today_ymd();
    let held = held::by_unit(&rows);
    let held_as = |row: &db::WantedRow| held.get(&(row.season, row.episode)).copied();
    let off = SwitchedOff::of(state, req)?;
    let (known, missing): (Vec<_>, Vec<_>) = build_wanted_rows_from(state, req, detail)?
        .into_iter()
        .filter(|row| !off.holds(row))
        .partition(|row| held_as(row).is_some());
    let dated = known
        .iter()
        .filter_map(|row| Some((held_as(row)?, row.air_date.as_deref())));
    let mut newly_aired = backfill_air_dates(state, &today, dated)?;
    let searchable = missing.iter().filter(|row| is_searchable(row, &today));
    newly_aired.extend(searchable.map(|row| row.id.clone()));
    db::claim_wanted(state.db(), &req.id, &missing, now_ms())?;
    Ok(newly_aired)
}

fn is_searchable(row: &db::WantedRow, today: &str) -> bool {
    row.air_date.as_deref().is_none_or(|aired| aired <= today)
}

/// Dates each row with the date TMDB gives beside it. Only ever fills a blank
/// -- a date already known is the one the ledger was built with -- and answers
/// the rows that just became searchable, their date being in the past.
pub(crate) fn backfill_air_dates<'a, S: HostStorage>(
    state: &S,
    today: &str,
    dated: impl Iterator<Item = (&'a db::WantedRow, Option<&'a str>)>,
) -> Result<Vec<String>> {
    let mut aired = Vec::new();
    for (row, date) in dated.filter(|(row, _)| row.air_date.is_none()) {
        let Some(date) = date else { continue };
        db::set_wanted_air_date(state.db(), &row.id, date, now_ms())?;
        if date <= today && row.status == "wanted" {
            aired.push(row.id.clone());
        }
    }
    Ok(aired)
}
