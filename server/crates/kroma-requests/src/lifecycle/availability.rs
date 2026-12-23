use std::collections::HashSet;

use anyhow::Result;

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::model::{MediaRequest, RequestKind, RequestStatus};

use super::notify::{notify_requester, publish, request_link};
use super::today_ymd;

#[cfg(test)]
mod tests;

#[derive(Debug, Default)]
pub struct MatchSummary {
    pub checked: usize,
    pub changed: usize,
}

/// Re-derive availability for every monitored title, then for every
/// non-terminal request.
pub fn availability_pass<S: HostStorage>(state: &S) -> Result<MatchSummary> {
    crate::monitoring::reconcile_pass(state)?;
    let conn = state.db().get()?;
    let all = db::list_requests(&conn, None)?;
    drop(conn);
    let mut summary = MatchSummary::default();
    for req in all {
        if matches!(req.status, RequestStatus::Denied | RequestStatus::Failed) {
            continue;
        }
        summary.checked += 1;
        if let Some(new_status) = match_one(state, &req.id)? {
            if new_status != req.status {
                summary.changed += 1;
                publish(state, &req.id, new_status);
            }
        }
    }
    Ok(summary)
}

/// Match one request against the local catalog, as far as its requester may
/// see it. `None` when no judgement is possible; never downgrades a request
/// that already reached `available`.
pub fn match_one<S: HostStorage>(state: &S, id: &str) -> Result<Option<RequestStatus>> {
    let conn = state.db().get()?;
    let Some(req) = db::get_request(&conn, id)? else {
        return Ok(None);
    };
    drop(conn);
    let Some(title_id) = title_for_requester(state, &req)? else {
        return Ok(None);
    };
    match req.kind {
        RequestKind::Movie => match_movie(state, &req).map(Some),
        RequestKind::Show => match_show(state, &req, &title_id),
    }
}

/// The catalogue title `req` names in a library its requester may see. A
/// request nobody is recorded for, or whose account is gone, takes the first.
pub(super) fn title_for_requester<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
) -> Result<Option<String>> {
    let requester = match req.requested_by.as_deref() {
        Some(user_id) => db::user_by_id(state.db(), user_id)?,
        None => None,
    };
    let titles = db::titles_by_tmdb(&*state.db().get()?, req.kind, req.tmdb_id)?;
    Ok(titles
        .into_iter()
        .find(|(_, library)| {
            requester
                .as_ref()
                .is_none_or(|user| user.sees_library(library))
        })
        .map(|(title_id, _)| title_id))
}

fn match_movie<S: HostStorage>(state: &S, req: &MediaRequest) -> Result<RequestStatus> {
    let conn = state.db().get()?;
    let wanted = db::wanted_for_request(&conn, &req.id)?;
    drop(conn);
    let ids: Vec<String> = wanted.into_iter().map(|row| row.id).collect();
    db::set_wanted_status(state.db(), &ids, "available", now_ms())?;
    reach(state, req, RequestStatus::Available)
}

fn match_show<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    show_id: &str,
) -> Result<Option<RequestStatus>> {
    let conn = state.db().get()?;
    let present: HashSet<(u32, u32)> = db::episodes_present(&conn, show_id)?.into_iter().collect();
    let wanted = db::wanted_for_request(&conn, &req.id)?;
    drop(conn);
    let tally = Tally::of(&wanted, &present, &today_ymd());
    db::set_wanted_status(state.db(), &tally.newly_available, "available", now_ms())?;
    let Some(status) = tally.status() else {
        return Ok(None);
    };
    // Never regress a fully-available request (e.g. a temporary unmount).
    if req.status == RequestStatus::Available {
        return Ok(Some(RequestStatus::Available));
    }
    reach(state, req, status).map(Some)
}

fn reach<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    status: RequestStatus,
) -> Result<RequestStatus> {
    if status != req.status {
        db::set_request_status(state.db(), &req.id, status, None, None, now_ms())?;
        let link = request_link(state, req);
        notify_requester(state, req, status, &link);
    }
    Ok(status)
}

struct Tally {
    aired: usize,
    held: usize,
    newly_available: Vec<String>,
}

impl Tally {
    fn of(wanted: &[db::WantedRow], present: &HashSet<(u32, u32)>, today: &str) -> Self {
        let has_aired = |date: &Option<String>| date.as_deref().is_none_or(|date| date <= today);
        let aired: Vec<((u32, u32), &db::WantedRow)> = wanted
            .iter()
            .filter(|row| has_aired(&row.air_date))
            .filter_map(|row| Some((row.season.zip(row.episode)?, row)))
            .collect();
        let held: Vec<&db::WantedRow> = aired
            .iter()
            .filter(|(unit, _)| present.contains(unit))
            .map(|(_, row)| *row)
            .collect();
        let newly_available = held.iter().filter(|row| row.status != "available");
        Self {
            aired: aired.len(),
            held: held.len(),
            newly_available: newly_available.map(|row| row.id.clone()).collect(),
        }
    }

    fn status(&self) -> Option<RequestStatus> {
        match self.held {
            0 => None,
            held if held == self.aired => Some(RequestStatus::Available),
            _ => Some(RequestStatus::PartiallyAvailable),
        }
    }
}
