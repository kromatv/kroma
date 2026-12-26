use std::collections::BTreeSet;

use anyhow::{anyhow, Result};

use kroma_module_host::HostStorage;

use crate::db::WantedRow;
use crate::lifecycle::shift_ymd;
use crate::model::{MinAvailability, MonitoredTitle, RequestKind, TitleRef};
use crate::title_rows::TitleRows;
use crate::tmdb::{self, discover::DiscoverRawDetail};

use super::preset::RosterEpisode;

pub(crate) fn tmdb_key<S: HostStorage>(state: &S) -> Result<String> {
    state
        .secret("tmdb")
        .ok_or_else(|| anyhow!("TMDB is not configured"))
}

pub(crate) fn fetch_detail<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
) -> Result<DiscoverRawDetail> {
    let title = TitleRef { kind, tmdb_id };
    fetch_detail_in(state, title, &state.metadata_language())
}

pub(crate) fn fetch_detail_in<S: HostStorage>(
    state: &S,
    title: TitleRef,
    language: &str,
) -> Result<DiscoverRawDetail> {
    let key = tmdb_key(state)?;
    tmdb::Reader::new(&key, language)
        .detail(title.kind, title.tmdb_id)
        .map_err(|()| anyhow!("TMDB lookup failed"))?
        .ok_or_else(|| anyhow!("title not found on TMDB"))
}

/// The episodes TMDB lists for `seasons`, one call per season.
pub(crate) fn roster<S: HostStorage>(
    state: &S,
    tmdb_id: u64,
    seasons: impl IntoIterator<Item = u32>,
) -> Result<Vec<RosterEpisode>> {
    let key = tmdb_key(state)?;
    let language = state.metadata_language();
    let reader = tmdb::Reader::new(&key, &language);
    let listed = seasons.into_iter().flat_map(|season| {
        let episodes = reader.season(tmdb_id, season).episodes;
        episodes.into_iter().map(move |e| RosterEpisode {
            season,
            episode: e.episode,
            air_date: e.air_date,
        })
    });
    Ok(listed.collect())
}

/// The original language as a tag, carrying the country of origin as its
/// region (`fr` from `CA` is `fr-CA`), so a VO rule can tell a Québec film.
pub(crate) fn original_language(detail: &DiscoverRawDetail) -> Option<String> {
    let code = detail.original_language.as_deref()?.to_ascii_lowercase();
    Some(match detail.origin_country.as_deref() {
        Some(country) if country.len() == 2 => format!("{code}-{}", country.to_ascii_uppercase()),
        _ => code,
    })
}

pub(crate) fn new_title(
    detail: &DiscoverRawDetail,
    added_by: Option<&str>,
    now: i64,
) -> MonitoredTitle {
    MonitoredTitle {
        kind: detail.kind,
        tmdb_id: detail.tmdb_id,
        title: detail.title.clone(),
        year: detail.year,
        poster_url: detail.poster_url.clone(),
        seasons: Vec::new(),
        monitor_new_seasons: false,
        min_availability: MinAvailability::default(),
        last_season: None,
        added_by: added_by.map(str::to_string),
        added_at: now,
        updated_at: now,
        original_language: original_language(detail),
        air_status: detail.status.clone(),
        refreshed_at: Some(now),
        known_episodes: Default::default(),
        aliases: detail.original_title.clone().into_iter().collect(),
    }
}

/// Records the last episode of each season in `listed` as known.
pub(crate) fn note_known<'a>(
    title: &mut MonitoredTitle,
    listed: impl IntoIterator<Item = &'a RosterEpisode>,
) {
    for episode in listed {
        note_episode(title, episode.season, episode.episode);
    }
}

/// Records `episode` as known, so it only joins again when a person switches
/// it on.
pub(crate) fn note_episode(title: &mut MonitoredTitle, season: u32, episode: u32) {
    let last = title.known_episodes.entry(season).or_insert(episode);
    *last = (*last).max(episode);
}

/// Whether `title` was already read with this episode in it.
pub(crate) fn knows(title: &MonitoredTitle, season: u32, episode: u32) -> bool {
    let last = title.known_episodes.get(&season);
    last.is_some_and(|&last| episode <= last)
}

/// Records the episodes of `dropped` as known. A season `title` was never read
/// with is read first: what is known of one is the last episode TMDB lists.
pub(crate) fn note_dropped<S: HostStorage>(
    state: &S,
    title: &mut MonitoredTitle,
    dropped: &[WantedRow],
) -> Result<()> {
    let units = dropped.iter().filter_map(|row| row.season.zip(row.episode));
    let unread: BTreeSet<u32> = units
        .clone()
        .map(|(season, _)| season)
        .filter(|season| !title.known_episodes.contains_key(season))
        .collect();
    note_known(title, &roster(state, title.tmdb_id, unread)?);
    for (season, episode) in units {
        note_episode(title, season, episode);
    }
    Ok(())
}

/// Adds `seasons` to the ones whose new episodes join `title`.
pub(crate) fn follow_seasons(title: &mut MonitoredTitle, seasons: impl IntoIterator<Item = u32>) {
    let followed: BTreeSet<u32> = title.seasons.iter().copied().chain(seasons).collect();
    title.seasons = followed.into_iter().collect();
}

/// Brings what TMDB says about a title into the stored row.
pub(crate) fn apply_detail(title: &mut MonitoredTitle, detail: &DiscoverRawDetail, now: i64) {
    title.title = detail.title.clone();
    title.year = detail.year;
    title.poster_url = detail.poster_url.clone().or(title.poster_url.take());
    title.original_language = original_language(detail).or(title.original_language.take());
    title.air_status = detail.status.clone();
    title.last_season = detail.seasons.iter().map(|s| s.season).max();
    if let Some(original) = &detail.original_title {
        if !title.aliases.contains(original) {
            title.aliases.push(original.clone());
        }
    }
    title.refreshed_at = Some(now);
    title.updated_at = now;
}

const CINEMA_TO_HOME_DAYS: i64 = 90;

/// When a film is searched from, by how early its title asks for it.
pub(crate) fn movie_air_date(min: MinAvailability, detail: &DiscoverRawDetail) -> Option<String> {
    match min {
        MinAvailability::Announced => None,
        MinAvailability::InCinemas => detail
            .cinema_date
            .clone()
            .or_else(|| detail.available_date.clone()),
        MinAvailability::Released => detail
            .home_date
            .clone()
            .or_else(|| shift_ymd(detail.cinema_date.as_deref()?, CINEMA_TO_HOME_DAYS)),
    }
}

/// The rows monitoring keeps for `title`, held by no request.
pub(crate) fn rows_of<'a>(title: &'a MonitoredTitle, imdb_id: Option<&'a str>) -> TitleRows<'a> {
    TitleRows {
        request_id: None,
        tmdb_id: title.tmdb_id,
        imdb_id,
        title: &title.title,
        year: title.year,
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::lifecycle::test_fixtures::raw_detail;

    #[test]
    fn a_title_learns_its_original_name_once() {
        let mut title = new_title(&raw_detail(None, None), None, 0);
        let mut detail = raw_detail(None, None);
        detail.original_title = Some("Le Film".into());

        apply_detail(&mut title, &detail, 1);
        apply_detail(&mut title, &detail, 2);

        assert_eq!(title.aliases, ["Le Film"]);
    }

    #[test]
    fn a_film_with_no_cinema_date_is_searched_from_the_first_date_known() {
        let detail = raw_detail(None, Some("2026-01-01"));

        let date = movie_air_date(MinAvailability::InCinemas, &detail);

        assert_eq!(date.as_deref(), Some("2026-01-01"));
    }

    #[test]
    fn followed_seasons_stay_in_order_and_are_named_once() {
        let mut title = new_title(&raw_detail(None, None), None, 0);
        title.seasons = vec![2, 4];

        follow_seasons(&mut title, [3, 2, 1]);

        assert_eq!(title.seasons, [1, 2, 3, 4]);
    }
}
