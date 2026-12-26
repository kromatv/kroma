use std::collections::BTreeSet;

use anyhow::{bail, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::held;
use crate::model::{EpisodeMonitoringBody, MonitoredTitle, RequestKind, SeasonSwitch};

use super::preset::RosterEpisode;
use super::title::{note_known, roster, rows_of};
use super::units::Units;
use super::{drop_rows, reconcile};

pub fn set_episodes<S: HostStorage>(
    state: &S,
    tmdb_id: u64,
    body: &EpisodeMonitoringBody,
) -> Result<MonitoredTitle> {
    let Some(mut title) = held::monitored(state, RequestKind::Show, tmdb_id)? else {
        bail!("the show is not monitored");
    };
    let (on, off) = switched(body);
    let listed = roster(state, tmdb_id, seasons_to_read(&on, &off))?;
    note_switched(&mut title, &listed, &on);
    let mut held = held::title_rows(state, title.kind, tmdb_id)?.into_iter();
    let imdb = held.find_map(|row| row.imdb_id);
    let added = rows_of(&title, imdb.as_deref()).episodes(&listed, &on);
    drop_rows(state, &mut title, |row| off.hold_row(row))?;
    db::insert_wanted(state.db(), &added, now_ms())?;

    title.seasons = seasons_after(&title.seasons, &body.seasons);
    title.updated_at = now_ms();
    db::upsert_monitored(state.db(), &title)?;
    reconcile::reconcile_title(state, title.kind, tmdb_id)?;
    Ok(title)
}

fn note_switched(title: &mut MonitoredTitle, listed: &[RosterEpisode], on: &Units) {
    let read: BTreeSet<u32> = title.known_episodes.keys().copied().collect();
    let is_noted = |e: &&RosterEpisode| on.seasons.contains(&e.season) || !read.contains(&e.season);
    note_known(title, listed.iter().filter(is_noted));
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

fn seasons_to_read(on: &Units, off: &Units) -> BTreeSet<u32> {
    let switched_off = off.episodes.iter().map(|(season, _)| *season);
    on.seasons_touched()
        .into_iter()
        .chain(switched_off)
        .collect()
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
