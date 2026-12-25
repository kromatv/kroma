//! Monitoring: the titles the server wants to hold, Sonarr and Radarr's model.
//! Synchronous and does network/DB work: call it from a blocking context.

mod episodes;
mod preset;
mod reconcile;
mod refresh;
mod search_now;
mod title;
mod units;

#[cfg(test)]
mod tests;

use std::collections::HashSet;

use anyhow::Result;

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::lifecycle::today_ymd;
use crate::model::{
    BulkMonitorBody, MediaRequest, MonitorBody, MonitorPreset, MonitoredTitle, RequestKind,
    RequestStatus, TitleRef,
};
use crate::tmdb::discover::DiscoverRawDetail;

pub use episodes::set_episodes;
pub(crate) use preset::RosterEpisode;
pub use reconcile::{reconcile_pass, ReconcileSummary};
pub use refresh::refresh_pass;
pub use search_now::search_now;
pub(crate) use title::{fetch_detail, roster, tmdb_key};
pub(crate) use units::Units;

use title::{
    apply_detail, follow_seasons, movie_air_date, new_title, note_episode, note_known, rows_of,
};

/// Monitors a title, or changes how it is monitored. A show monitored for the
/// first time with no preset takes `All`.
pub fn monitor<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
    body: &MonitorBody,
    added_by: Option<&str>,
) -> Result<MonitoredTitle> {
    let detail = fetch_detail(state, kind, tmdb_id)?;
    let existing = stored(state, kind, tmdb_id)?;
    let preset = body
        .preset
        .or(existing.is_none().then_some(MonitorPreset::All));
    let choice = preset.map(|preset| preset::Choice {
        preset,
        specials: body.monitor_specials,
    });
    let mut title = described(existing, &detail, added_by);
    title.min_availability = body.min_availability.unwrap_or(title.min_availability);
    if kind == RequestKind::Movie {
        monitor_movie(state, &title, &detail)?;
    } else if let Some(choice) = choice {
        apply_preset(state, &mut title, &detail, choice)?;
    }
    title.monitor_new_seasons = body
        .monitor_new_seasons
        .unwrap_or(title.monitor_new_seasons);
    db::upsert_monitored(state.db(), &title)?;
    reconcile::reconcile_title(state, kind, tmdb_id)?;
    Ok(title)
}

fn stored<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
) -> Result<Option<MonitoredTitle>> {
    let conn = state.db().get()?;
    Ok(db::get_monitored(&conn, kind, tmdb_id)?)
}

fn described(
    existing: Option<MonitoredTitle>,
    detail: &DiscoverRawDetail,
    added_by: Option<&str>,
) -> MonitoredTitle {
    let now = now_ms();
    let mut title = existing.unwrap_or_else(|| new_title(detail, added_by, now));
    apply_detail(&mut title, detail, now);
    title
}

#[derive(Debug, Default)]
pub struct BulkSummary {
    pub monitored: usize,
    pub failed: Vec<(TitleRef, String)>,
}

/// [`monitor`] over many titles; one that fails does not stop the rest.
pub fn monitor_many<S: HostStorage>(
    state: &S,
    body: &BulkMonitorBody,
    added_by: Option<&str>,
) -> BulkSummary {
    let mut summary = BulkSummary::default();
    for title in &body.titles {
        match monitor(state, title.kind, title.tmdb_id, &body.settings, added_by) {
            Ok(_) => {
                summary.monitored += 1;
                if body.settings.search_now {
                    let _ = search_now(state, title.kind, title.tmdb_id, &[]);
                }
            }
            Err(e) => summary.failed.push((*title, format!("{e:#}"))),
        }
    }
    summary
}

/// Stops monitoring a title. The rows monitoring held go with it; what an open
/// request asked for stays, and requests themselves are left as they are.
pub fn unmonitor<S: HostStorage>(state: &S, kind: RequestKind, tmdb_id: u64) -> Result<bool> {
    db::delete_monitored(state.db(), kind, tmdb_id)
}

/// The rows a title WOULD have, persisting nothing: a film's one row, or the
/// episodes of `season` (every season when `None`). What a search for a title
/// nobody monitors is aimed at.
pub fn preview_rows<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
    season: Option<u32>,
) -> Result<Vec<db::WantedRow>> {
    let detail = fetch_detail(state, kind, tmdb_id)?;
    let title = new_title(&detail, None, now_ms());
    let rows = rows_of(&title, detail.imdb_id.as_deref());
    if kind == RequestKind::Movie {
        let air_date = movie_air_date(title.min_availability, &detail);
        return Ok(vec![rows.movie(air_date)]);
    }
    let seasons: Vec<u32> = match season {
        Some(season) => vec![season],
        None => detail.seasons.iter().map(|s| s.season).collect(),
    };
    let listed = roster(state, tmdb_id, seasons)?;
    Ok(listed.iter().map(|e| rows.episode(e)).collect())
}

/// Monitors what an approved request asked for: its seasons join the title's,
/// and a request for the whole show also takes the seasons still to come.
pub(crate) fn monitor_for_request<S: HostStorage>(
    state: &S,
    req: &MediaRequest,
    detail: &DiscoverRawDetail,
) -> Result<()> {
    let existing = stored(state, req.kind, req.tmdb_id)?;
    let mut title = described(existing, detail, req.requested_by.as_deref());
    if req.kind == RequestKind::Show {
        follow_seasons(&mut title, Units::asked_by(req, detail).seasons);
        title.monitor_new_seasons |= req.seasons.is_none() && req.episodes.is_none();
        let held = units_held(state, req.tmdb_id)?;
        for (season, episode) in held {
            if title.seasons.contains(&season) {
                note_episode(&mut title, season, episode);
            }
        }
    }
    db::upsert_monitored(state.db(), &title)
}

fn units_held<S: HostStorage>(state: &S, tmdb_id: u64) -> Result<Vec<(u32, u32)>> {
    let conn = state.db().get()?;
    let rows = db::wanted_for_title(&conn, RequestKind::Show, tmdb_id)?;
    Ok(rows
        .iter()
        .filter_map(|row| row.season.zip(row.episode))
        .collect())
}

fn monitor_movie<S: HostStorage>(
    state: &S,
    title: &MonitoredTitle,
    detail: &DiscoverRawDetail,
) -> Result<()> {
    let air_date = movie_air_date(title.min_availability, detail);
    let row = rows_of(title, detail.imdb_id.as_deref()).movie(air_date);
    db::insert_wanted(state.db(), std::slice::from_ref(&row), now_ms())?;
    db::set_movie_air_date(state.db(), title.tmdb_id, row.air_date.as_deref(), now_ms())
}

fn apply_preset<S: HostStorage>(
    state: &S,
    title: &mut MonitoredTitle,
    detail: &DiscoverRawDetail,
    choice: preset::Choice,
) -> Result<()> {
    let on_disk = episodes_on_disk(state, title.tmdb_id)?;
    let seasons: Vec<u32> = std::iter::once(0)
        .chain(detail.seasons.iter().map(|s| s.season))
        .collect();
    let read = preset::seasons_to_read(choice, &seasons, &on_disk);
    let listed = roster(state, title.tmdb_id, read)?;
    let selection = preset::select(choice, &listed, &on_disk, &today_ymd());
    let chosen: HashSet<(u32, u32)> = selection.episodes.into_iter().collect();

    let rows = rows_of(title, detail.imdb_id.as_deref());
    let added: Vec<db::WantedRow> = listed
        .iter()
        .filter(|e| chosen.contains(&(e.season, e.episode)))
        .map(|e| rows.episode(e))
        .collect();
    db::delete_wanted(state.db(), &rows_left_out(state, title.tmdb_id, &chosen)?)?;
    db::insert_wanted(state.db(), &added, now_ms())?;
    title.seasons = selection.seasons;
    title.monitor_new_seasons = selection.monitor_new_seasons;
    note_known(title, &listed);
    Ok(())
}

fn episodes_on_disk<S: HostStorage>(state: &S, tmdb_id: u64) -> Result<HashSet<(u32, u32)>> {
    let conn = state.db().get()?;
    Ok(reconcile::on_disk(&conn, RequestKind::Show, tmdb_id)?.units)
}

fn rows_left_out<S: HostStorage>(
    state: &S,
    tmdb_id: u64,
    chosen: &HashSet<(u32, u32)>,
) -> Result<Vec<String>> {
    let conn = state.db().get()?;
    let rows = db::wanted_for_title(&conn, RequestKind::Show, tmdb_id)?;
    let held_open = rows_of_open_requests(&conn, &rows)?;
    let is_chosen = |row: &db::WantedRow| {
        let unit = row.season.zip(row.episode);
        unit.is_some_and(|unit| chosen.contains(&unit))
    };
    let left_out = rows
        .into_iter()
        .filter(|row| !is_chosen(row) && !held_open.contains(&row.id));
    Ok(left_out.map(|row| row.id).collect())
}

fn rows_of_open_requests(conn: &db::PooledConn, rows: &[db::WantedRow]) -> Result<HashSet<String>> {
    let asked: HashSet<&str> = rows
        .iter()
        .filter_map(|r| r.request_id.as_deref())
        .collect();
    let mut open = HashSet::new();
    for request_id in asked {
        if db::get_request(conn, request_id)?.is_some_and(|request| is_open(request.status)) {
            open.insert(request_id);
        }
    }
    let is_held = |row: &&db::WantedRow| {
        let request_id = row.request_id.as_deref();
        request_id.is_some_and(|id| open.contains(id))
    };
    Ok(rows
        .iter()
        .filter(is_held)
        .map(|row| row.id.clone())
        .collect())
}

pub(crate) fn is_open(status: RequestStatus) -> bool {
    !matches!(
        status,
        RequestStatus::Available | RequestStatus::Denied | RequestStatus::Failed
    )
}
