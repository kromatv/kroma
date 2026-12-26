//! A title as TMDB describes it, joined with its wanted ledger and the library.
//! Wider than the ledger on purpose: an admin has to see the seasons and
//! episodes nobody asked for to decide whether to go and get them, and has to
//! see what the library already holds of each one to decide whether it is
//! worth replacing. The ledger is a request's own rows, or every row of a
//! monitored title.
//!
//! Synchronous and does network/DB work: call it from a blocking context.

use std::collections::{HashMap, HashSet};

use anyhow::Result;

use kroma_module_host::HostStorage;

use crate::db;
use crate::held;
use crate::lifecycle::today_ymd;
use crate::model::{
    LedgerEpisode, LedgerSeason, RequestCoverage, RequestKind, RequestLedgerView,
    SeasonLedgerView, TitleRef, VideoStream,
};
use crate::monitoring::{fetch_detail_in, tmdb_key};
use crate::tmdb::{EpisodeArt, Reader, discover::RawSeason};

#[cfg(test)]
mod tests;

type OnDisk = HashMap<(u32, u32), db::EpisodeOnDisk>;

struct Subject {
    of: TitleRef,
    title: Option<String>,
    year: Option<u32>,
    coverage: RequestCoverage,
    rows: Vec<db::WantedRow>,
}

struct Describe<'a, S> {
    state: &'a S,
    language: &'a str,
}

/// The request's seasons, tallied against the ledger and the library. Costs one
/// TMDB detail call; the per-episode rows are fetched a season at a time by
/// [`season_ledger`].
///
/// `language` is the TMDB tag the titles and overviews come back in.
pub fn ledger<S: HostStorage>(
    state: &S,
    request_id: &str,
    language: &str,
) -> Result<RequestLedgerView> {
    let subject = request_subject(state, request_id)?;
    Describe { state, language }.title(subject)
}

/// One season's episodes, from TMDB, flagged with what the request covers and
/// what the library holds.
pub fn season_ledger<S: HostStorage>(
    state: &S,
    request_id: &str,
    season: u32,
    language: &str,
) -> Result<SeasonLedgerView> {
    let subject = request_subject(state, request_id)?;
    Describe { state, language }.season(&subject, season)
}

/// [`ledger`] for a title by its TMDB identity: every row it has, monitored or
/// asked for, against the library.
pub fn title_ledger<S: HostStorage>(
    state: &S,
    kind: RequestKind,
    tmdb_id: u64,
    language: &str,
) -> Result<RequestLedgerView> {
    let subject = title_subject(state, kind, tmdb_id)?;
    Describe { state, language }.title(subject)
}

/// [`season_ledger`] for a show by its TMDB id.
pub fn title_season_ledger<S: HostStorage>(
    state: &S,
    tmdb_id: u64,
    season: u32,
    language: &str,
) -> Result<SeasonLedgerView> {
    let subject = title_subject(state, RequestKind::Show, tmdb_id)?;
    Describe { state, language }.season(&subject, season)
}

fn request_subject<S: HostStorage>(state: &S, request_id: &str) -> Result<Subject> {
    let req = held::request(state, request_id)?;
    Ok(Subject {
        of: TitleRef {
            kind: req.kind,
            tmdb_id: req.tmdb_id,
        },
        rows: held::request_rows(state, &req.id)?,
        title: Some(req.title),
        year: req.year,
        coverage: RequestCoverage {
            seasons: req.seasons,
            episodes: req.episodes,
        },
    })
}

fn title_subject<S: HostStorage>(state: &S, kind: RequestKind, tmdb_id: u64) -> Result<Subject> {
    let monitored = held::monitored(state, kind, tmdb_id)?;
    Ok(Subject {
        of: TitleRef { kind, tmdb_id },
        rows: held::title_rows(state, kind, tmdb_id)?,
        title: monitored.as_ref().map(|m| m.title.clone()),
        year: monitored.as_ref().and_then(|m| m.year),
        coverage: RequestCoverage {
            seasons: monitored.map(|m| m.seasons),
            episodes: None,
        },
    })
}

impl<S: HostStorage> Describe<'_, S> {
    fn title(&self, subject: Subject) -> Result<RequestLedgerView> {
        let detail = fetch_detail_in(self.state, subject.of, self.language)?;
        let TitleRef { kind, tmdb_id } = subject.of;
        let conn = self.state.db().get()?;
        let present = on_disk(&conn, subject.of)?;
        let local_id = db::title_by_tmdb(&conn, kind, tmdb_id)?;
        drop(conn);
        let seasons = detail.seasons.into_iter();
        Ok(RequestLedgerView {
            kind,
            tmdb_id,
            title: subject.title.unwrap_or(detail.title),
            year: subject.year.or(detail.year),
            today: today_ymd(),
            coverage: subject.coverage,
            poster_url: detail.poster_url,
            backdrop_url: detail.backdrop_url,
            overview: detail.overview,
            seasons: seasons.map(|s| tallied(s, &subject.rows, &present)).collect(),
            on_disk: kind == RequestKind::Movie && local_id.is_some(),
            local_id,
            air_date: detail.available_date,
        })
    }

    fn season(&self, subject: &Subject, season: u32) -> Result<SeasonLedgerView> {
        if subject.of.kind != RequestKind::Show {
            let episodes = Vec::new();
            return Ok(SeasonLedgerView { season, episodes });
        }
        let conn = self.state.db().get()?;
        let known = Known {
            files: on_disk(&conn, subject.of)?,
            held_open: db::rows_held_by_requests(&conn, &subject.rows)?,
            rows: held::by_unit(&subject.rows),
        };
        drop(conn);
        let key = tmdb_key(self.state)?;
        let listed = Reader::new(&key, self.language).season(subject.of.tmdb_id, season);
        let episodes = listed.episodes.into_iter();
        Ok(SeasonLedgerView {
            season,
            episodes: episodes.map(|e| known.episode(season, e)).collect(),
        })
    }
}

struct Known<'a> {
    files: OnDisk,
    held_open: HashSet<String>,
    rows: HashMap<held::Unit, &'a db::WantedRow>,
}

impl Known<'_> {
    fn episode(&self, season: u32, listed: EpisodeArt) -> LedgerEpisode {
        let episode = listed.episode;
        let row = self.rows.get(&(Some(season), Some(episode)));
        let file = self.files.get(&(season, episode));
        LedgerEpisode {
            season,
            episode,
            name: listed.name,
            overview: listed.overview,
            air_date: listed.air_date,
            still_url: listed.still_url,
            rating: listed.rating,
            on_disk: file.is_some(),
            wanted_id: row.map(|w| w.id.clone()),
            held_by_request: row.is_some_and(|w| self.held_open.contains(&w.id)),
            wanted_status: row.map(|w| w.status.clone()),
            item_id: file.map(|f| f.item_id.clone()),
            video: file.and_then(video_of),
            duration_ms: file.and_then(|f| f.duration_ms),
        }
    }
}

fn tallied(listed: RawSeason, rows: &[db::WantedRow], present: &OnDisk) -> LedgerSeason {
    let season = listed.season;
    let requested = rows.iter().filter(|row| row.season == Some(season));
    let on_disk = present.keys().filter(|(held, _)| *held == season);
    LedgerSeason {
        season,
        name: listed.name,
        air_date: listed.air_date,
        episode_count: listed.episode_count,
        requested: requested.count() as u32,
        on_disk: on_disk.count() as u32,
        poster_url: listed.poster_url,
    }
}

fn video_of(file: &db::EpisodeOnDisk) -> Option<VideoStream> {
    file.codec.as_ref().map(|codec| VideoStream {
        codec: codec.clone(),
        width: file.width,
        height: file.height,
        hdr: file.hdr,
        bit_depth: file.bit_depth,
        ..VideoStream::default()
    })
}

fn on_disk(conn: &db::PooledConn, title: TitleRef) -> Result<OnDisk> {
    let show_id = match title.kind {
        RequestKind::Movie => None,
        RequestKind::Show => db::show_by_tmdb(conn, title.tmdb_id)?,
    };
    let Some(show_id) = show_id else {
        return Ok(OnDisk::new());
    };
    Ok(db::episodes_on_disk(conn, &show_id)?
        .into_iter()
        .map(|row| ((row.season, row.episode), row))
        .collect())
}
