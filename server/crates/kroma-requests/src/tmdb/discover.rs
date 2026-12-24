//! TMDB discovery: search/trending/detail for titles the library may NOT have
//! yet the request flow's window onto the outside catalog. Same JSON transport
//! as the core's library enrichment; returns plain adapter
//! structs the services layer flags against the local catalog + open requests
//! before they become wire types.

use serde::{Deserialize, Serialize};

use crate::model::metadata::{CastMember, CrewMember};
use crate::model::{CountryRatings, RequestKind};

mod detail;
mod english;
mod hits;
mod release;
#[cfg(test)]
mod tests;
mod wire;

/// One search/trending hit, unflagged.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct DiscoverHit {
    pub kind: RequestKind,
    pub tmdb_id: u64,
    pub title: String,
    // Often the only title a scene release matches; empty when TMDB omits it.
    pub original_title: String,
    pub year: Option<u32>,
    pub poster_url: Option<String>,
    pub backdrop_url: Option<String>,
    pub overview: Option<String>,
    pub rating: Option<f32>,
}

#[derive(Debug, Clone, Default)]
pub struct DiscoverPage {
    pub hits: Vec<DiscoverHit>,
    pub page: u32,
    pub total_pages: u32,
}

/// A title's detail for the request flow (movie runtime / show seasons).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct DiscoverRawDetail {
    pub kind: RequestKind,
    pub tmdb_id: u64,
    pub title: String,
    pub year: Option<u32>,
    pub poster_url: Option<String>,
    pub backdrop_url: Option<String>,
    pub overview: Option<String>,
    pub tagline: Option<String>,
    pub genres: Vec<String>,
    pub tmdb_genre_ids: Vec<u32>,
    pub rating: Option<f32>,
    pub runtime_min: Option<u32>,
    pub imdb_id: Option<String>,
    // Regular seasons only (specials / season 0 excluded), ascending.
    pub seasons: Vec<RawSeason>,
    pub cast: Vec<CastMember>,
    // Directors / creators / writers, directors first.
    pub crew: Vec<CrewMember>,
    // TMDB recommendations for the "Titres similaires" rail (unflagged).
    pub similar: Vec<DiscoverHit>,
    pub studios: Vec<String>,
    pub ratings: CountryRatings,
    // TMDB airing status ("Returning Series"/"Ended"/"Canceled" for shows;
    // "Released"/"Post Production"/… for movies). Feeds the refresh skip gate.
    pub status: Option<String>,
    // Show only: `(air_date YYYY-MM-DD, season, episode)`; `None` for movies /
    // shows with nothing upcoming.
    pub next_air: Option<(String, u32, u32)>,
    // Movie only: soonest date the film can be seen (home, else theatrical,
    // else the basic release_date), `YYYY-MM-DD`; `None` for shows.
    pub available_date: Option<String>,
    // Movie only: the digital or physical release, with no fallback: a film
    // still only in cinemas has none.
    pub home_date: Option<String>,
    // Movie only: the theatrical release, else the basic release_date.
    pub cinema_date: Option<String>,
    // ISO 639-1, and the first ISO 3166-1 country of origin.
    pub original_language: Option<String>,
    // The title in its own language, when TMDB gives it one apart from `title`.
    pub original_title: Option<String>,
    pub origin_country: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct RawSeason {
    pub season: u32,
    pub name: Option<String>,
    pub episode_count: u32,
    pub air_date: Option<String>,
    pub poster_url: Option<String>,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DiscoverScope {
    Movies,
    Shows,
    All,
}

// Truncates a TMDB date/datetime ("2024-02-27T00:00:00.000Z") to `YYYY-MM-DD`.
pub(super) fn ymd(s: &str) -> Option<String> {
    s.get(..10).map(str::to_string)
}

pub(super) fn year_of(date: Option<&str>) -> Option<u32> {
    date.and_then(|d| d.get(..4)).and_then(|y| y.parse().ok())
}
