use std::collections::HashMap;

use anyhow::Result;

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::model::{MediaRequest, RequestKind, RequestStatus};
use crate::tmdb::discover;

use super::today_ymd;
use super::wanted::build_wanted_rows_from;
use crate::monitoring::{fetch_detail, is_open};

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
    let all = db::list_requests(&conn, None)?;
    drop(conn);
    let now = now_ms();
    let mut refreshed = 0usize;
    let mut newly_aired: Vec<String> = Vec::new();
    for req in all.iter().filter(|req| needs_refresh(req, now)) {
        match refresh_one(state, req) {
            Ok(aired) => {
                newly_aired.extend(aired);
                refreshed += 1;
            }
            // A per-request failure must not abort the pass; the next cron retries.
            Err(e) => {
                tracing::warn!(target: "requests", request = %req.id, "refresh failed: {e:#}");
            }
        }
    }
    if !newly_aired.is_empty() {
        db::reset_wanted_search(state.db(), &newly_aired, now)?;
        tracing::info!(target: "requests", count = newly_aired.len(), "newly aired, searching now");
        state.trigger_job("acquisition.search", "episode-aired");
    }
    Ok(refreshed + crate::monitoring::refresh_pass(state)?)
}

// The ids of rows this refresh found to be airable now: newly inserted rows
// already past their air date, plus rows whose date was backfilled into the
// past. Both are cases where waiting for the next cron tick loses a day.
fn refresh_one<S: HostStorage>(state: &S, req: &MediaRequest) -> Result<Vec<String>> {
    let detail = fetch_detail(state, req.kind, req.tmdb_id)?;
    let today = today_ymd();
    let (newly_aired, next_air_date) = match req.kind {
        RequestKind::Show => (
            refresh_wanted(state, req, &detail, &today)?,
            detail.next_air.as_ref().map(|(date, _, _)| date.as_str()),
        ),
        RequestKind::Movie => {
            let release = AirDate::of(detail.available_date.as_deref(), &today);
            (refresh_release(state, req, release)?, release.upcoming())
        }
    };
    db::set_request_air(
        state.db(),
        &req.id,
        detail.status.as_deref(),
        next_air_date,
        now_ms(),
    )?;
    Ok(newly_aired)
}

/// A date TMDB gives, and whether that day has come.
#[derive(Clone, Copy)]
pub(crate) struct AirDate<'a> {
    date: Option<&'a str>,
    has_aired: bool,
}

impl<'a> AirDate<'a> {
    pub(crate) fn of(date: Option<&'a str>, today: &str) -> Self {
        Self {
            date,
            has_aired: date.is_some_and(|date| date <= today),
        }
    }

    fn upcoming(self) -> Option<&'a str> {
        self.date.filter(|_| !self.has_aired)
    }
}

fn refresh_release<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    release: AirDate,
) -> Result<Vec<String>> {
    let mut newly_aired = Vec::new();
    for row in &wanted_by(state, req)? {
        if backfill_air_date(state, row, release)? {
            newly_aired.push(row.id.clone());
        }
    }
    Ok(newly_aired)
}

fn wanted_by<S: HostStorage>(state: &S, req: &MediaRequest) -> Result<Vec<db::WantedRow>> {
    let conn = state.db().get()?;
    Ok(db::wanted_for_request(&conn, &req.id)?)
}

// Additive only: inserts missing (season, episode) rows and backfills air dates.
// Never deletes a row and never changes a row's status. Answers with the rows
// that became searchable in the process. An empty ledger is never seeded, only
// extended: a pending request must stay empty or the search pass would grab
// before a moderator green-lit it. A settled one is not extended either: its
// title's monitoring takes over, which knows what a person switched off.
fn refresh_wanted<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    detail: &discover::DiscoverRawDetail,
    today: &str,
) -> Result<Vec<String>> {
    let existing = wanted_by(state, req)?;
    if existing.is_empty() || !is_open(req.status) {
        return Ok(Vec::new());
    }
    let desired = build_wanted_rows_from(state, req, detail)?;

    // Key on (season, episode), not id: a row minted under an older id formula
    // must still dedup.
    let have: HashMap<(Option<u32>, Option<u32>), &db::WantedRow> = existing
        .iter()
        .map(|w| ((w.season, w.episode), w))
        .collect();

    let mut missing: Vec<db::WantedRow> = Vec::new();
    let mut newly_aired: Vec<String> = Vec::new();
    for row in desired {
        let Some(held) = have.get(&(row.season, row.episode)) else {
            missing.push(row);
            continue;
        };
        if backfill_air_date(state, held, AirDate::of(row.air_date.as_deref(), today))? {
            newly_aired.push(held.id.clone());
        }
    }
    let searchable = missing.iter().filter(|row| is_searchable(row, today));
    newly_aired.extend(searchable.map(|row| row.id.clone()));
    db::claim_wanted(state.db(), &req.id, &missing, now_ms())?;
    Ok(newly_aired)
}

fn is_searchable(row: &db::WantedRow, today: &str) -> bool {
    row.air_date.as_deref().is_none_or(|aired| aired <= today)
}

/// Dates a row TMDB has since dated. Only ever fills a blank -- a date already
/// known is the one the ledger was built with -- and says whether the row just
/// became searchable, its date being in the past.
pub(crate) fn backfill_air_date<S: HostStorage>(
    state: &S,
    row: &db::WantedRow,
    aired: AirDate,
) -> Result<bool> {
    let (None, Some(date)) = (&row.air_date, aired.date) else {
        return Ok(false);
    };
    db::set_wanted_air_date(state.db(), &row.id, date, now_ms())?;
    Ok(aired.has_aired && row.status == "wanted")
}
