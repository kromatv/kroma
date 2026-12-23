//! What a search is for: a request, or a title by its TMDB identity, and the
//! ledger rows each one is searched against.

use anyhow::{Result, anyhow};
use kroma::db::{self, WantedRow};
use kroma::domain::{MediaRequest, MonitoredTitle, RequestKind};
use kroma::host::HostStorage;
use serde::Deserialize;

use super::targets::SearchScope;

/// The thing a search and its grab answer to.
#[derive(Debug, Clone, PartialEq, Eq, Deserialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum Subject {
    #[serde(rename_all = "camelCase")]
    Request { request_id: String },
    #[serde(rename_all = "camelCase")]
    Title { kind: RequestKind, tmdb_id: u64 },
}

impl Subject {
    pub fn request(id: &str) -> Self {
        Subject::Request {
            request_id: id.to_string(),
        }
    }

    pub fn cache_key(&self, scope: SearchScope) -> String {
        match self {
            Subject::Request { request_id } => format!("{request_id}|{}", scope.cache_key()),
            Subject::Title { kind, tmdb_id } => {
                format!("{}:{tmdb_id}|{}", kind.as_str(), scope.cache_key())
            }
        }
    }
}

/// A subject, resolved: the title it is about, the ledger as it stands, and the
/// rows a search over a scope is aimed at.
pub struct Resolved {
    pub kind: RequestKind,
    pub tmdb_id: u64,
    pub title: String,
    pub year: Option<u32>,
    pub request_id: Option<String>,
    pub ledger: Vec<WantedRow>,
    pub searched: Vec<WantedRow>,
}

pub fn resolve<S: HostStorage>(
    state: &S,
    subject: &Subject,
    scope: SearchScope,
) -> Result<Resolved> {
    match subject {
        Subject::Request { request_id } => resolve_request(state, request_id, scope),
        Subject::Title { kind, tmdb_id } => resolve_title(state, *kind, *tmdb_id, scope),
    }
}

fn resolve_request<S: HostStorage>(state: &S, id: &str, scope: SearchScope) -> Result<Resolved> {
    let conn = state.db().get()?;
    let req = db::get_request(&conn, id)?.ok_or_else(|| anyhow!("request not found"))?;
    let mut ledger = db::wanted_for_request(&conn, id)?;
    drop(conn);
    // A pending request has no ledger yet: search as if it were approved, so a
    // moderator can look before green-lighting.
    if ledger.is_empty() {
        kroma_module_sdk::requests::lifecycle::preview_wanted(state, &req, &mut ledger)?;
    }
    let mut searched = forced_wanted(&ledger);
    searched.extend(rows_outside_request(state, &req, &searched, scope)?);
    Ok(Resolved {
        kind: req.kind,
        tmdb_id: req.tmdb_id,
        title: req.title,
        year: req.year,
        request_id: Some(req.id),
        ledger,
        searched,
    })
}

fn resolve_title<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
    scope: SearchScope,
) -> Result<Resolved> {
    let conn = state.db().get()?;
    let ledger = db::wanted_for_title(&conn, kind, tmdb_id)?;
    let monitored = db::get_monitored(&conn, kind, tmdb_id)?;
    let request_id = db::find_open_request(&conn, kind, tmdb_id)?.map(|r| r.id);
    drop(conn);
    let mut searched = forced_wanted(&ledger);
    if !covers(&searched, scope) {
        let season = scope.season();
        let previews =
            kroma_module_sdk::requests::monitoring::preview_rows(state, kind, tmdb_id, season)?;
        add_missing(&mut searched, previews);
    }
    let (title, year) = name_of(monitored, searched.first());
    Ok(Resolved {
        kind,
        tmdb_id,
        title,
        year,
        request_id,
        ledger,
        searched,
    })
}

fn name_of(
    monitored: Option<MonitoredTitle>,
    sample: Option<&WantedRow>,
) -> (String, Option<u32>) {
    let sample_year = sample.and_then(|w| w.year);
    match monitored {
        Some(m) => (m.title, m.year.or(sample_year)),
        None => (
            sample.map(|w| w.title.clone()).unwrap_or_default(),
            sample_year,
        ),
    }
}

fn covers(rows: &[WantedRow], scope: SearchScope) -> bool {
    match scope.season() {
        Some(season) => rows.iter().any(|w| w.season == Some(season)),
        None => !rows.is_empty(),
    }
}

fn add_missing(rows: &mut Vec<WantedRow>, previews: Vec<WantedRow>) {
    let held: Vec<_> = rows.iter().map(|w| (w.season, w.episode)).collect();
    rows.extend(
        previews
            .into_iter()
            .filter(|row| !held.contains(&(row.season, row.episode))),
    );
}

// An explicit search covers everything in reach whatever its state, so a row
// already grabbed or on disk can be searched again: the target builders only
// look at `wanted` rows, so they get a copy that says so.
fn forced_wanted(ledger: &[WantedRow]) -> Vec<WantedRow> {
    ledger
        .iter()
        .cloned()
        .map(|mut w| {
            w.status = "wanted".into();
            w
        })
        .collect()
}

// The rows are synthesized from TMDB and never persisted, so a grab of one flips
// no ledger row: the availability pass picks the file up once it lands.
fn rows_outside_request<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    wanted: &[WantedRow],
    scope: SearchScope,
) -> Result<Vec<WantedRow>> {
    let Some(season) = scope.season() else {
        return Ok(Vec::new());
    };
    if wanted.iter().any(|w| w.season == Some(season)) {
        return Ok(Vec::new());
    }
    kroma_module_sdk::requests::request_ledger::preview_season_rows(state, req, season)
}

#[cfg(test)]
mod tests;
