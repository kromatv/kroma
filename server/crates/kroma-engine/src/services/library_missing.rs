//! Library "missing" scan (Sonarr-style): diff TMDB's aired episode list against
//! what's on disk for every enriched show and record the gaps in `library_gaps`.
//! Best-effort and per-show isolated: a vanished TMDB id or transient error skips
//! that show, not the whole run. Only episodes with a past/today air date count
//! as missing; movies are out of scope (present or not, no partial state).

use std::collections::HashSet;

use anyhow::{anyhow, Context as _, Result};

use kroma_module_host::HostStorage;

use crate::db::{self, Pool};
use crate::infra::metadata::discover::DiscoverRawDetail;
use crate::infra::metadata::title_detail::{keep_title_detail, TitleAsk};
use crate::infra::metadata::Reader;
use crate::model::Show;
use crate::services::jobs::now_ms;
use crate::services::requests::today_ymd;

// One missing episode: `(season, episode, air_date)`.
type Gap = (u32, u32, Option<String>);

#[derive(Debug, Default)]
pub struct MissingScanSummary {
    // Only counts shows with a TMDB id.
    pub shows: usize,
    pub with_gaps: usize,
    // Missing episodes need a past/today air date to count.
    pub episodes: usize,
}

/// Scan every library show, recording each one's missing aired episodes. Reports
/// progress + honours cancellation between shows (a full scan is a lot of TMDB
/// calls). Rewrites `library_gaps` per show, so a show that is now complete has
/// its rows cleared.
pub fn scan<S: HostStorage>(
    state: &S,
    progress: &dyn Fn(usize, usize),
    cancelled: &dyn Fn() -> bool,
) -> Result<MissingScanSummary> {
    let asked = Asked::by(state)?;
    let shows = db::list_shows(state.db(), None)?;
    let total = shows.len();
    let mut summary = MissingScanSummary::default();

    for (i, show) in shows.iter().enumerate() {
        if cancelled() {
            break;
        }
        progress(i, total);
        let Some(tmdb_id) = show.metadata.as_ref().map(|m| m.tmdb_id) else {
            continue; // not enriched yet no TMDB episode list to diff against
        };
        summary.shows += 1;
        let missing = asked.record(show, tmdb_id)?;
        summary.with_gaps += usize::from(missing > 0);
        summary.episodes += missing;
    }
    progress(total, total);
    Ok(summary)
}

struct Asked<'a, S> {
    state: &'a S,
    key: String,
    lang: String,
    today: String,
}

impl<'a, S: HostStorage> Asked<'a, S> {
    fn by(state: &'a S) -> Result<Self> {
        Ok(Self {
            state,
            key: state
                .secret("tmdb")
                .ok_or_else(|| anyhow!("TMDB is not configured"))?,
            lang: state.metadata_language(),
            today: today_ymd(),
        })
    }

    // How many episodes the show is missing. A show TMDB did not answer for keeps
    // the rows it had.
    fn record(&self, show: &Show, tmdb_id: u64) -> Result<usize> {
        let (poster, episodes) = match self.missing_of(&show.id, tmdb_id) {
            Ok(found) => found,
            Err(e) => {
                tracing::warn!(target: "library", show = %show.id, "missing scan failed: {e:#}");
                return Ok(0);
            }
        };
        // Rewrite even when empty, so a now-complete show is cleared.
        let gaps = db::ShowGaps {
            show_id: &show.id,
            tmdb_id,
            title: &show.title,
            poster_url: poster.as_deref(),
            episodes: &episodes,
        };
        db::replace_show_gaps(self.state.db(), &gaps, now_ms())?;
        Ok(episodes.len())
    }

    // The show's poster (for the gap rows), and its aired episodes not on disk.
    fn missing_of(&self, show_id: &str, tmdb_id: u64) -> Result<(Option<String>, Vec<Gap>)> {
        let ask = TitleAsk::show(&self.key, &self.lang, tmdb_id);
        let detail = read_show(self.state.db(), ask)?;
        let conn = self.state.db().get()?;
        let present: HashSet<(u32, u32)> =
            db::episodes_present(&conn, show_id)?.into_iter().collect();
        drop(conn);

        let reader = Reader::new(&self.key, &self.lang);
        let mut gaps: Vec<Gap> = Vec::new();
        // `detail.seasons` already excludes specials (season 0).
        for s in &detail.seasons {
            if season_on_disk(s.season, s.episode_count, &present) {
                continue;
            }
            for ep in reader.season(tmdb_id, s.season).episodes {
                let aired = ep.air_date.as_ref().is_some_and(|d| *d <= self.today);
                if aired && !present.contains(&(s.season, ep.episode)) {
                    gaps.push((s.season, ep.episode, ep.air_date));
                }
            }
        }
        Ok((detail.poster_url, gaps))
    }
}

fn read_show(pool: &Pool, ask: TitleAsk) -> Result<DiscoverRawDetail> {
    let read = ask.read().map_err(|()| anyhow!("TMDB lookup failed"))?;
    let detail = read.context("show not found on TMDB")?;
    keep_title_detail(pool, &ask, &detail);
    Ok(detail)
}

fn season_on_disk(season: u32, episode_count: u32, present: &HashSet<(u32, u32)>) -> bool {
    episode_count > 0 && (1..=episode_count).all(|episode| present.contains(&(season, episode)))
}

#[cfg(test)]
mod tests;
