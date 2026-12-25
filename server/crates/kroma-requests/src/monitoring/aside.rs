use anyhow::Result;
use serde::{Deserialize, Serialize};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::model::{EpisodeRef, MonitoredTitle, RequestKind, TitleRef};

use super::stored;
use super::title::note_episode;

/// What monitoring held of a film or of some episodes, kept so that
/// [`take_back`] monitors them again the way they were.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct SetAside {
    film: Option<MonitoredTitle>,
    rows: Vec<db::WantedRow>,
}

/// Stops monitoring one film, or `episodes` of a show that stays monitored.
/// Reads nothing from TMDB. What an open request asked for stays, as with
/// [`super::unmonitor`].
pub fn set_aside<S: HostStorage>(
    state: &S,
    title: TitleRef,
    episodes: &[EpisodeRef],
) -> Result<SetAside> {
    match title.kind {
        RequestKind::Movie => film_aside(state, title.tmdb_id),
        RequestKind::Show => episodes_aside(state, title.tmdb_id, episodes),
    }
}

fn film_aside<S: HostStorage>(state: &S, tmdb_id: u64) -> Result<SetAside> {
    let film = stored(state, RequestKind::Movie, tmdb_id)?;
    let rows = free_rows(state, RequestKind::Movie, tmdb_id)?;
    db::delete_monitored(state.db(), RequestKind::Movie, tmdb_id)?;
    Ok(SetAside { film, rows })
}

fn episodes_aside<S: HostStorage>(
    state: &S,
    tmdb_id: u64,
    episodes: &[EpisodeRef],
) -> Result<SetAside> {
    let mut rows = free_rows(state, RequestKind::Show, tmdb_id)?;
    rows.retain(|row| episodes.iter().any(|episode| is_row_of(row, episode)));
    if let Some(mut show) = stored(state, RequestKind::Show, tmdb_id)? {
        for EpisodeRef { season, episode } in episodes {
            note_episode(&mut show, *season, *episode);
        }
        db::upsert_monitored(state.db(), &show)?;
    }
    let ids: Vec<String> = rows.iter().map(|row| row.id.clone()).collect();
    db::delete_wanted(state.db(), &ids)?;
    Ok(SetAside { film: None, rows })
}

fn is_row_of(row: &db::WantedRow, episode: &EpisodeRef) -> bool {
    row.season == Some(episode.season) && row.episode == Some(episode.episode)
}

fn free_rows<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
) -> Result<Vec<db::WantedRow>> {
    let conn = state.db().get()?;
    let mut rows = db::wanted_for_title(&conn, kind, tmdb_id)?;
    let held_open = db::rows_held_by_requests(&conn, &rows)?;
    rows.retain(|row| !held_open.contains(&row.id));
    Ok(rows)
}

/// Monitors again what [`set_aside`] stopped. A film somebody monitored in the
/// meantime keeps the way they chose, and a show nobody monitors any more
/// stays that way.
pub fn take_back<S: HostStorage>(state: &S, aside: &SetAside) -> Result<()> {
    if let Some(film) = &aside.film {
        if stored(state, RequestKind::Movie, film.tmdb_id)?.is_none() {
            monitor_again(state, film)?;
        }
    }
    let mut rows = Vec::new();
    for row in &aside.rows {
        if is_monitored(state, row)? {
            rows.push(db::WantedRow {
                request_id: still_there(state, row.request_id.as_deref())?,
                ..row.clone()
            });
        }
    }
    db::insert_wanted(state.db(), &rows, now_ms())
}

fn monitor_again<S: HostStorage>(state: &S, film: &MonitoredTitle) -> Result<()> {
    let nobodys = || MonitoredTitle {
        added_by: None,
        ..film.clone()
    };
    db::upsert_monitored(state.db(), film).or_else(|_| db::upsert_monitored(state.db(), &nobodys()))
}

fn is_monitored<S: HostStorage>(state: &S, row: &db::WantedRow) -> Result<bool> {
    let kind = match row.season {
        Some(_) => RequestKind::Show,
        None => RequestKind::Movie,
    };
    Ok(stored(state, kind, row.tmdb_id)?.is_some())
}

fn still_there<S: HostStorage>(state: &S, request_id: Option<&str>) -> Result<Option<String>> {
    let Some(id) = request_id else {
        return Ok(None);
    };
    let conn = state.db().get()?;
    let there = db::request_status(&conn, id)?.is_some();
    Ok(there.then(|| id.to_string()))
}
