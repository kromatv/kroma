use serde::Deserialize;

use crate::model::metadata::CastMember;
use crate::model::DiscoverEpisode;

use super::common::{build_cast, filled, timed, voted, RawCredits};
use super::{Reader, IMG};

const MAX_CAST: usize = 12;

#[derive(Debug, Clone)]
pub struct EpisodeArt {
    pub episode: u32,
    /// Its still, as small as a row of a list draws it.
    pub still_url: Option<String>,
    /// The same still, as wide as a page draws it.
    pub wide_still_url: Option<String>,
    pub name: Option<String>,
    pub overview: Option<String>,
    pub air_date: Option<String>,
    pub rating: Option<f32>,
    pub runtime_min: Option<u32>,
}

impl From<EpisodeArt> for DiscoverEpisode {
    fn from(e: EpisodeArt) -> Self {
        Self {
            episode: e.episode,
            name: e.name,
            overview: e.overview,
            still_url: e.still_url,
            air_date: e.air_date,
            runtime_min: e.runtime_min,
        }
    }
}

#[derive(Debug, Clone, Default)]
pub struct SeasonData {
    pub episodes: Vec<EpisodeArt>,
    pub cast: Vec<CastMember>,
    pub poster_url: Option<String>,
    /// The season's name, `Season 1` where it has none of its own.
    pub name: Option<String>,
    pub overview: Option<String>,
}

impl Reader<'_> {
    /// Fetches one season's episodes and cast in a single TMDB call. Returns empty
    /// data on any failure: season enrichment is best-effort and must never break
    /// show enrichment.
    pub fn season(self, tv_id: u64, season: u32) -> SeasonData {
        let path = format!("tv/{tv_id}/season/{season}");
        let asked = [("append_to_response", "credits".to_string())];
        self.read(&path, &asked)
            .map(SeasonResp::into_data)
            .unwrap_or_default()
    }
}

impl SeasonResp {
    fn into_data(self) -> SeasonData {
        let cast = self.credits.map(|c| c.cast).unwrap_or_default();
        SeasonData {
            episodes: self.episodes.into_iter().map(EpisodeArt::from).collect(),
            cast: build_cast(cast, MAX_CAST),
            poster_url: self.poster_path.map(|p| format!("{IMG}/w500{p}")),
            name: filled(self.name),
            overview: filled(self.overview),
        }
    }
}

impl From<RawEpisode> for EpisodeArt {
    fn from(e: RawEpisode) -> Self {
        let still = |width: &str| e.still_path.as_ref().map(|p| format!("{IMG}/{width}{p}"));
        Self {
            episode: e.episode_number,
            still_url: still("w300"),
            wide_still_url: still("w1280"),
            name: filled(e.name),
            overview: filled(e.overview),
            air_date: filled(e.air_date),
            rating: voted(e.vote_average),
            runtime_min: timed(e.runtime),
        }
    }
}

/// Fetches one season in several languages, keyed by language code. Languages
/// that return nothing are omitted.
pub fn season_episodes_multi(
    api_key: &str,
    langs: &[&str],
    tv_id: u64,
    season: u32,
) -> std::collections::HashMap<String, SeasonData> {
    langs
        .iter()
        .filter_map(|&language| {
            let reader = Reader::new(api_key, language);
            let data = reader.season(tv_id, season);
            (!data.episodes.is_empty() || !data.cast.is_empty())
                .then(|| (language.to_string(), data))
        })
        .collect()
}

#[derive(Debug, Deserialize)]
struct SeasonResp {
    #[serde(default)]
    episodes: Vec<RawEpisode>,
    name: Option<String>,
    overview: Option<String>,
    poster_path: Option<String>,
    credits: Option<RawCredits>,
}

#[derive(Debug, Deserialize)]
struct RawEpisode {
    #[serde(default)]
    episode_number: u32,
    still_path: Option<String>,
    name: Option<String>,
    overview: Option<String>,
    air_date: Option<String>,
    vote_average: Option<f32>,
    runtime: Option<u32>,
}

#[cfg(test)]
mod tests {
    use super::*;

    use serde_json::json;

    use crate::testing::{reader, FakeTmdb};

    #[test]
    fn a_season_crosses_to_discover_under_the_keys_a_client_reads() {
        let tmdb = FakeTmdb::start(|_| {
            let pilot = json!({ "episode_number": 1, "name": "Pilot", "overview": "It begins.",
                "still_path": "/s1.jpg", "air_date": "2025-10-01", "runtime": 52 });
            let untitled = json!({ "episode_number": 2, "name": "", "runtime": 0 });
            (200, json!({ "episodes": [pilot, untitled] }))
        });

        let season = reader("fr-FR").season(1399, 1);

        let episodes: Vec<DiscoverEpisode> = season.episodes.into_iter().map(Into::into).collect();
        assert_eq!(
            serde_json::to_value(episodes).unwrap(),
            json!([
                { "episode": 1, "name": "Pilot", "overview": "It begins.",
                  "stillUrl": "https://image.tmdb.org/t/p/w300/s1.jpg", "airDate": "2025-10-01",
                  "runtimeMin": 52 },
                { "episode": 2, "name": null, "overview": null, "stillUrl": null, "airDate": null,
                  "runtimeMin": null },
            ])
        );
        assert!(tmdb.requests()[0].starts_with("/tv/1399/season/1?"));
        assert!(tmdb.requests()[0].contains("language=fr-FR"));
    }

    #[test]
    fn a_season_keeps_the_poster_tmdb_gives_it() {
        let _tmdb = FakeTmdb::start(|_| (200, json!({ "episodes": [], "poster_path": "/p.jpg" })));

        let season = reader("fr-FR").season(1399, 1);

        assert_eq!(
            season.poster_url.as_deref(),
            Some("https://image.tmdb.org/t/p/w500/p.jpg")
        );
    }

    #[test]
    fn a_season_keeps_the_name_and_the_summary_tmdb_gives_it() {
        let named = json!({ "episodes": [], "name": "Book One: Water", "overview": "" });
        let _tmdb = FakeTmdb::start(move |_| (200, named.clone()));

        let season = reader("en-US").season(246, 1);

        assert_eq!(
            (season.name.as_deref(), season.overview),
            (Some("Book One: Water"), None)
        );
    }

    #[test]
    fn an_episode_keeps_a_low_score_and_a_short_length_but_not_a_zero() {
        let scored = json!({ "episode_number": 1, "vote_average": 0.4, "runtime": 1 });
        let bare =
            json!({ "episode_number": 2, "vote_average": 0.0, "runtime": 0, "air_date": "" });
        let body = json!({ "episodes": [scored, bare] });
        let _tmdb = FakeTmdb::start(move |_| (200, body.clone()));

        let episodes = reader("en-US").season(246, 1).episodes;

        assert_eq!(
            (episodes[0].rating, episodes[0].runtime_min),
            (Some(0.4), Some(1))
        );
        assert_eq!((episodes[1].rating, episodes[1].runtime_min), (None, None));
        assert_eq!(episodes[1].air_date, None);
    }

    #[test]
    fn a_season_is_kept_in_each_language_that_says_something_of_it() {
        let answers = [
            json!({}),
            json!({ "credits": { "cast": [{ "name": "Zach" }] } }),
            json!({ "episodes": [{ "episode_number": 1 }] }),
        ];
        let mut next = answers.into_iter();
        let next = std::sync::Mutex::new(move || next.next().unwrap());
        let _tmdb = FakeTmdb::start(move |_| (200, (next.lock().unwrap())()));

        let seasons = season_episodes_multi("key", &["xx", "en", "fr"], 246, 1);

        assert_eq!(seasons.len(), 2);
        assert_eq!(seasons["en"].cast[0].name, "Zach");
        assert_eq!(seasons["fr"].episodes[0].episode, 1);
    }

    #[test]
    fn a_season_tmdb_does_not_answer_for_is_an_empty_one() {
        let _tmdb = FakeTmdb::start(|_| (500, json!({})));

        let season = reader("en-US").season(246, 1);

        assert!(season.episodes.is_empty() && season.cast.is_empty());
        assert_eq!((season.name, season.poster_url), (None, None));
    }
}
