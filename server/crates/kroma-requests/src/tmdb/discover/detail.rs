use crate::model::RequestKind;

use super::super::common::{build_cast, build_crew, filled, studios_of, timed, voted};
use super::super::{Reader, IMG};
use super::english::english;
use super::hits::hit_from;
use super::release::{movie_dates, MovieDates};
use super::wire::{DetailResp, RawEpisodeStub, RawSeasonResp};
use super::{year_of, DiscoverHit, DiscoverRawDetail, RawSeason};

const MAX_CAST: usize = 12;
const MAX_CREW: usize = 6;
const MAX_SIMILAR: usize = 12;

// `recommendations` is TMDB's editorially-tuned "more like this" (better than the
// raw `similar` genre overlap); `credits` carries cast + crew. `release_dates`
// holds a movie's typed home-availability windows (digital / physical /
// theatrical) and its age ratings, `content_ratings` a show's. `translations`
// stands in for an overview or tagline the asked language lacks.
const MOVIE_BLOCKS: &str = "external_ids,credits,recommendations,release_dates,translations";
const SHOW_BLOCKS: &str = "external_ids,credits,recommendations,content_ratings,translations";

impl Reader<'_> {
    /// One title's detail, `None` when TMDB has no such title.
    // The `()` Err is the unit error threaded up from `tmdb_json` via `?`; callers only
    // care ok/err, so a richer error type would add nothing here.
    #[allow(clippy::result_unit_err)]
    pub fn detail(self, kind: RequestKind, tmdb_id: u64) -> Result<Option<DiscoverRawDetail>, ()> {
        let (path, blocks) = match kind {
            RequestKind::Movie => ("movie", MOVIE_BLOCKS),
            RequestKind::Show => ("tv", SHOW_BLOCKS),
        };
        let path = format!("{path}/{tmdb_id}");
        let found: DetailResp = self.read(&path, &[("append_to_response", blocks.to_string())])?;
        Ok(found.read(kind, tmdb_id))
    }
}

impl DetailResp {
    /// The title this answer describes, or `None` when it names none.
    pub(super) fn read(mut self, kind: RequestKind, tmdb_id: u64) -> Option<DiscoverRawDetail> {
        let title = self.title.take().or(self.name.take())?;
        let original = self.original_title.take().or(self.original_name.take());
        let dates = self.dates(kind);
        let credits = self.credits.take().unwrap_or_default();
        Some(DiscoverRawDetail {
            kind,
            tmdb_id,
            original_title: filled(original).filter(|original| *original != title),
            title,
            cast: build_cast(credits.cast, MAX_CAST),
            crew: build_crew(credits.crew, std::mem::take(&mut self.created_by), MAX_CREW),
            similar: self.similar(kind),
            available_date: dates.available,
            home_date: dates.home,
            cinema_date: dates.cinema,
            ..self.described()
        })
    }

    fn dates(&self, kind: RequestKind) -> MovieDates {
        match kind {
            RequestKind::Movie => {
                movie_dates(self.release_dates.as_ref(), self.release_date.as_deref())
            }
            RequestKind::Show => MovieDates::default(),
        }
    }

    // A recommendation names no media type: it is of the kind of its title.
    fn similar(&mut self, kind: RequestKind) -> Vec<DiscoverHit> {
        let page = self.recommendations.take();
        page.map(|page| page.results)
            .unwrap_or_default()
            .into_iter()
            .filter_map(|hit| hit_from(kind, hit))
            .take(MAX_SIMILAR)
            .collect()
    }

    fn described(mut self) -> DiscoverRawDetail {
        let english = english(self.translations.take());
        let external = self.external_ids.take().and_then(|ids| ids.imdb_id);
        DiscoverRawDetail {
            overview: filled(self.overview.take()).or(english.overview),
            tagline: filled(self.tagline.take()).or(english.tagline),
            imdb_id: filled(self.imdb_id.take().or(external)),
            ..self.facts()
        }
    }

    fn facts(self) -> DiscoverRawDetail {
        let rated = self.release_dates.or(self.content_ratings);
        let first_day = self.release_date.or(self.first_air_date);
        DiscoverRawDetail {
            year: year_of(first_day.as_deref()),
            ratings: rated.map(|r| r.every_country()).unwrap_or_default(),
            poster_url: self.poster_path.map(|p| format!("{IMG}/w500{p}")),
            backdrop_url: self.backdrop_path.map(|p| format!("{IMG}/w1280{p}")),
            tmdb_genre_ids: self.genres.iter().map(|g| g.id).collect(),
            genres: self.genres.into_iter().map(|g| g.name).collect(),
            rating: voted(self.vote_average),
            runtime_min: timed(self.runtime),
            seasons: self.seasons.into_iter().filter_map(season_of).collect(),
            studios: studios_of(self.production_companies, self.networks),
            status: filled(self.status),
            next_air: self.next_episode_to_air.and_then(next_air_of),
            original_language: filled(self.original_language),
            origin_country: self.origin_country.into_iter().next(),
            ..DiscoverRawDetail::default()
        }
    }
}

// Specials are season 0, and no request is made for them.
fn season_of(raw: RawSeasonResp) -> Option<RawSeason> {
    Some(RawSeason {
        season: raw.season_number.filter(|season| *season > 0)?,
        name: filled(raw.name),
        episode_count: raw.episode_count.unwrap_or(0),
        air_date: filled(raw.air_date),
        poster_url: raw.poster_path.map(|p| format!("{IMG}/w342{p}")),
    })
}

fn next_air_of(next: RawEpisodeStub) -> Option<(String, u32, u32)> {
    let season = next.season_number.unwrap_or(0);
    let episode = next.episode_number.unwrap_or(0);
    Some((filled(next.air_date)?, season, episode))
}
