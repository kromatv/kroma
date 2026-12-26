use anyhow::{Context, Result};

use kroma_module_host::HostStorage;
use kroma_primitives::now_ms;

use crate::db;
use crate::held;
use crate::lifecycle::{backfill_air_dates, refresh_each, today_ymd};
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
    let today = today_ymd();
    refresh_each(state, due_titles(state)?, |title| {
        let (kind, tmdb_id) = (title.kind.as_str(), title.tmdb_id);
        refresh_one(state, title, &today).with_context(|| format!("{kind} {tmdb_id}"))
    })
}

fn due_titles<S: HostStorage>(state: &S) -> Result<Vec<MonitoredTitle>> {
    let conn = state.db().get()?;
    let mut titles = db::list_monitored(&conn)?;
    let settled_movies = db::available_movies(&conn)?;
    let now = now_ms();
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
    let rows = held::title_rows(state, title.kind, title.tmdb_id)?;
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

fn unit_of(episode: &RosterEpisode) -> held::Unit {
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
        let held = held::by_unit(self.rows);
        let unheld = listed.iter().filter(|e| !held.contains_key(&unit_of(e)));
        let added = self.announced_since(title, unheld);
        let dated = listed
            .iter()
            .filter_map(|e| Some((*held.get(&unit_of(e))?, e.air_date.as_deref())));
        let mut aired = backfill_air_dates(self.state, self.today, dated)?;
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
