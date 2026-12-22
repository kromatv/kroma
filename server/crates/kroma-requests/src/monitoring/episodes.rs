use std::collections::{BTreeSet, HashSet};

use anyhow::{bail, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::model::{EpisodeMonitoringBody, MonitoredTitle, RequestKind, SeasonSwitch};

use super::title::{episode_row, note_known, roster};
use super::{reconcile, rows_of_open_requests};

pub fn set_episodes<S: HostStorage>(
    state: &S,
    tmdb_id: u64,
    body: &EpisodeMonitoringBody,
) -> Result<MonitoredTitle> {
    let mut show = monitored_show(state, tmdb_id)?;
    let (on, off) = switched(body);
    let listed = roster(state, tmdb_id, &seasons_to_read(&on, &off))?;
    let imdb = show.rows.iter().find_map(|r| r.imdb_id.clone());
    let added: Vec<db::WantedRow> = listed
        .iter()
        .filter(|e| on.hold(e.season, e.episode))
        .map(|e| episode_row(&show.title, imdb.as_deref(), e))
        .collect();
    db::delete_wanted(state.db(), &show.rows_to_drop(&off))?;
    db::insert_wanted(state.db(), &added, now_ms())?;

    show.title.seasons = seasons_after(&show.title.seasons, &body.seasons);
    show.title.updated_at = now_ms();
    note_known(&mut show.title, &listed);
    db::upsert_monitored(state.db(), &show.title)?;
    reconcile::reconcile_title(state, RequestKind::Show, tmdb_id)?;
    Ok(show.title)
}

struct Show {
    title: MonitoredTitle,
    rows: Vec<db::WantedRow>,
    held_open: HashSet<String>,
}

impl Show {
    fn rows_to_drop(&self, off: &Units) -> Vec<String> {
        self.rows
            .iter()
            .filter(|row| !self.held_open.contains(&row.id) && off.hold_row(row))
            .map(|row| row.id.clone())
            .collect()
    }
}

fn monitored_show<S: HostStorage>(state: &S, tmdb_id: u64) -> Result<Show> {
    let conn = state.db().get()?;
    let Some(title) = db::get_monitored(&conn, RequestKind::Show, tmdb_id)? else {
        bail!("the show is not monitored");
    };
    let rows = db::wanted_for_title(&conn, RequestKind::Show, tmdb_id)?;
    let held_open = rows_of_open_requests(&conn, &rows)?;
    Ok(Show {
        title,
        rows,
        held_open,
    })
}

#[derive(Default)]
struct Units {
    seasons: BTreeSet<u32>,
    episodes: HashSet<(u32, u32)>,
}

impl Units {
    fn hold(&self, season: u32, episode: u32) -> bool {
        self.seasons.contains(&season) || self.episodes.contains(&(season, episode))
    }

    fn hold_row(&self, row: &db::WantedRow) -> bool {
        row.season
            .zip(row.episode)
            .is_some_and(|(season, episode)| self.hold(season, episode))
    }
}

fn switched(body: &EpisodeMonitoringBody) -> (Units, Units) {
    let (mut on, mut off) = (Units::default(), Units::default());
    for switch in &body.seasons {
        let units = if switch.monitored { &mut on } else { &mut off };
        units.seasons.insert(switch.season);
    }
    for switch in &body.episodes {
        let units = if switch.monitored { &mut on } else { &mut off };
        let unit = (switch.episode.season, switch.episode.episode);
        units.episodes.insert(unit);
    }
    (on, off)
}

fn seasons_to_read(on: &Units, off: &Units) -> Vec<u32> {
    let mut seasons = on.seasons.clone();
    seasons.extend(on.episodes.iter().chain(&off.episodes).map(|(s, _)| *s));
    seasons.into_iter().collect()
}

fn seasons_after(monitored: &[u32], switches: &[SeasonSwitch]) -> Vec<u32> {
    let mut seasons: BTreeSet<u32> = monitored.iter().copied().collect();
    for switch in switches {
        if switch.monitored {
            seasons.insert(switch.season);
        } else {
            seasons.remove(&switch.season);
        }
    }
    seasons.into_iter().collect()
}
