use std::collections::HashMap;

use anyhow::Result;

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::lifecycle::{backfill_air_date, today_ymd, AirDate};
use crate::model::{MonitoredTitle, RequestKind};

use crate::tmdb::discover::DiscoverRawDetail;

use super::title::{
    apply_detail, fetch_detail, follow_seasons, movie_air_date, note_known, roster, rows_of,
};
use super::RosterEpisode;

pub(super) const REFRESH_MIN_INTERVAL_MS: i64 = 6 * 60 * 60 * 1000;

/// Re-reads every monitored title from TMDB: a show's monitored seasons take
/// the episodes announced since, a season announced above the last one joins
/// when the show takes new seasons, an undated episode gets its date, and a
/// film takes whatever its availability now works out to. Rows that became
/// searchable are put first in line and the search is woken.
pub fn refresh_pass<S: HostStorage>(state: &S) -> Result<usize> {
    let now = now_ms();
    let today = today_ymd();
    let mut refreshed = 0;
    let mut newly_aired: Vec<String> = Vec::new();
    for title in due_titles(state, now)? {
        match refresh_one(state, title, &today) {
            Ok(aired) => {
                newly_aired.extend(aired);
                refreshed += 1;
            }
            Err(e) => tracing::warn!(target: "monitoring", "refresh failed: {e:#}"),
        }
    }
    if !newly_aired.is_empty() {
        db::reset_wanted_search(state.db(), &newly_aired, now)?;
        state.trigger_job("acquisition.search", "episode-aired");
    }
    Ok(refreshed)
}

fn due_titles<S: HostStorage>(state: &S, now: i64) -> Result<Vec<MonitoredTitle>> {
    let conn = state.db().get()?;
    let mut titles = db::list_monitored(&conn)?;
    let settled_movies = db::available_movies(&conn)?;
    titles.retain(|title| {
        let settled = title.kind == RequestKind::Movie && settled_movies.contains(&title.tmdb_id);
        !settled && needs_refresh(title, now)
    });
    Ok(titles)
}

pub(super) fn needs_refresh(title: &MonitoredTitle, now: i64) -> bool {
    let recent = title
        .refreshed_at
        .is_some_and(|at| now - at < REFRESH_MIN_INTERVAL_MS);
    let ended = matches!(title.air_status.as_deref(), Some("Ended" | "Canceled"));
    !recent && !(title.kind == RequestKind::Show && ended && title.refreshed_at.is_some())
}

fn refresh_one<S: HostStorage>(
    state: &S,
    mut title: MonitoredTitle,
    today: &str,
) -> Result<Vec<String>> {
    let detail = fetch_detail(state, title.kind, title.tmdb_id)?;
    let conn = state.db().get()?;
    let rows = db::wanted_for_title(&conn, title.kind, title.tmdb_id)?;
    drop(conn);
    let last_before = title.last_season;
    apply_detail(&mut title, &detail, now_ms());
    let refresh = Refresh {
        state,
        detail: &detail,
        rows: &rows,
        today,
    };
    let aired = match title.kind {
        RequestKind::Movie => refresh.redate_movie(&title)?,
        RequestKind::Show => {
            take_new_seasons(&mut title, last_before, &detail);
            refresh.extend_seasons(&mut title)?
        }
    };
    db::upsert_monitored(state.db(), &title)?;
    Ok(aired)
}

fn take_new_seasons(
    title: &mut MonitoredTitle,
    last_before: Option<u32>,
    detail: &DiscoverRawDetail,
) {
    if title.monitor_new_seasons {
        let listed = detail.seasons.iter().map(|s| s.season);
        let is_new = |season: &u32| last_before.is_some_and(|last| *season > last);
        follow_seasons(title, listed.filter(is_new));
    }
}

type RowsByUnit<'a> = HashMap<(Option<u32>, Option<u32>), &'a db::WantedRow>;

fn unit_of(episode: &RosterEpisode) -> (Option<u32>, Option<u32>) {
    (Some(episode.season), Some(episode.episode))
}

struct Refresh<'a, S> {
    state: &'a S,
    detail: &'a DiscoverRawDetail,
    rows: &'a [db::WantedRow],
    today: &'a str,
}

impl<S: HostStorage> Refresh<'_, S> {
    fn redate_movie(&self, title: &MonitoredTitle) -> Result<Vec<String>> {
        let date = movie_air_date(title.min_availability, self.detail);
        let Some(row) = self.rows.first().filter(|row| row.air_date != date) else {
            return Ok(Vec::new());
        };
        db::set_movie_air_date(self.state.db(), title.tmdb_id, date.as_deref(), now_ms())?;
        let is_out = date.as_deref().is_none_or(|date| date <= self.today);
        let searchable = row.status == "wanted" && is_out;
        Ok(searchable.then(|| row.id.clone()).into_iter().collect())
    }

    // Additive only: an episode announced since the last look joins, a row with no
    // date gets one, and nothing is removed or re-statused. An episode that was
    // already known and has no row was switched off, so it stays off.
    fn extend_seasons(&self, title: &mut MonitoredTitle) -> Result<Vec<String>> {
        let open = open_seasons(title, self.detail, self.rows);
        let listed = roster(self.state, title.tmdb_id, open)?;
        let held: RowsByUnit = self
            .rows
            .iter()
            .map(|row| ((row.season, row.episode), row))
            .collect();
        let unheld = listed.iter().filter(|e| !held.contains_key(&unit_of(e)));
        let added = self.announced_since(title, unheld);
        let mut aired = self.backfill_air_dates(&listed, &held)?;
        let is_out =
            |row: &&db::WantedRow| row.air_date.as_deref().is_some_and(|d| d <= self.today);
        aired.extend(added.iter().filter(is_out).map(|row| row.id.clone()));
        db::insert_wanted(self.state.db(), &added, now_ms())?;
        note_known(title, &listed);
        Ok(aired)
    }

    fn announced_since<'e>(
        &self,
        title: &MonitoredTitle,
        unheld: impl Iterator<Item = &'e RosterEpisode>,
    ) -> Vec<db::WantedRow> {
        let is_new = |episode: &&RosterEpisode| {
            let known = title.known_episodes.get(&episode.season);
            known.is_none_or(|&known| episode.episode > known)
        };
        let rows = rows_of(title, self.detail.imdb_id.as_deref());
        unheld.filter(is_new).map(|e| rows.episode(e)).collect()
    }

    fn backfill_air_dates(
        &self,
        listed: &[RosterEpisode],
        held: &RowsByUnit<'_>,
    ) -> Result<Vec<String>> {
        let mut aired = Vec::new();
        for episode in listed {
            let Some(row) = held.get(&unit_of(episode)) else {
                continue;
            };
            let date = AirDate::of(episode.air_date.as_deref(), self.today);
            if backfill_air_date(self.state, row, date)? {
                aired.push(row.id.clone());
            }
        }
        Ok(aired)
    }
}

fn open_seasons(
    title: &MonitoredTitle,
    detail: &DiscoverRawDetail,
    rows: &[db::WantedRow],
) -> Vec<u32> {
    title
        .seasons
        .iter()
        .copied()
        .filter(|&season| {
            let counted = detail
                .seasons
                .iter()
                .find(|listed| listed.season == season)
                .map(|listed| listed.episode_count);
            let known = title.known_episodes.get(&season).copied();
            let undated = rows
                .iter()
                .any(|row| row.season == Some(season) && row.air_date.is_none());
            undated || counted.is_none() || counted != known
        })
        .collect()
}
