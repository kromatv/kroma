use serde::Deserialize;

use super::super::certifications::Certifications;
use super::super::common::{Company, RawCreatedBy, RawCredits};

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub(super) struct PageResp {
    pub(super) page: u32,
    pub(super) total_pages: u32,
    pub(super) results: Vec<RawHit>,
}

#[derive(Debug, Deserialize)]
pub(super) struct RawHit {
    pub(super) id: u64,
    pub(super) media_type: Option<String>,
    pub(super) title: Option<String>,
    pub(super) name: Option<String>,
    pub(super) original_title: Option<String>,
    pub(super) original_name: Option<String>,
    pub(super) overview: Option<String>,
    pub(super) poster_path: Option<String>,
    pub(super) backdrop_path: Option<String>,
    pub(super) release_date: Option<String>,
    pub(super) first_air_date: Option<String>,
    pub(super) vote_average: Option<f32>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub(super) struct DetailResp {
    pub(super) title: Option<String>,
    pub(super) name: Option<String>,
    pub(super) overview: Option<String>,
    pub(super) tagline: Option<String>,
    pub(super) poster_path: Option<String>,
    pub(super) backdrop_path: Option<String>,
    pub(super) release_date: Option<String>,
    pub(super) first_air_date: Option<String>,
    pub(super) vote_average: Option<f32>,
    pub(super) runtime: Option<u32>,
    pub(super) genres: Vec<RawGenre>,
    pub(super) imdb_id: Option<String>,
    pub(super) external_ids: Option<RawExternalIds>,
    pub(super) seasons: Vec<RawSeasonResp>,
    pub(super) credits: Option<RawCredits>,
    pub(super) created_by: Vec<RawCreatedBy>,
    pub(super) recommendations: Option<PageResp>,
    // Show: "Returning Series"/"Ended"/"Canceled"/"In Production"; movie:
    // "Released"/"Post Production"/…
    pub(super) status: Option<String>,
    pub(super) next_episode_to_air: Option<RawEpisodeStub>,
    // Parsed for the coming-soon calendar (later phase); not read yet.
    #[allow(dead_code)]
    pub(super) last_episode_to_air: Option<RawEpisodeStub>,
    // Backs the calendar's completeness check (later phase); not read yet.
    #[allow(dead_code)]
    pub(super) number_of_episodes: Option<u32>,
    pub(super) release_dates: Option<Certifications>,
    pub(super) content_ratings: Option<Certifications>,
    pub(super) production_companies: Vec<Company>,
    pub(super) networks: Vec<Company>,
    pub(super) translations: Option<TranslationsResp>,
    pub(super) original_language: Option<String>,
    pub(super) original_title: Option<String>,
    pub(super) original_name: Option<String>,
    pub(super) origin_country: Vec<String>,
}

#[derive(Debug, Deserialize)]
pub(super) struct RawGenre {
    pub(super) id: u32,
    pub(super) name: String,
}

#[derive(Debug, Deserialize)]
pub(super) struct RawExternalIds {
    pub(super) imdb_id: Option<String>,
}

#[derive(Debug, Deserialize)]
pub(super) struct RawSeasonResp {
    pub(super) season_number: Option<u32>,
    pub(super) name: Option<String>,
    pub(super) episode_count: Option<u32>,
    pub(super) air_date: Option<String>,
    pub(super) poster_path: Option<String>,
}

#[derive(Debug, Deserialize)]
pub(super) struct RawEpisodeStub {
    pub(super) air_date: Option<String>,
    pub(super) season_number: Option<u32>,
    pub(super) episode_number: Option<u32>,
}

#[derive(Debug, Deserialize)]
pub(super) struct TranslationsResp {
    #[serde(default)]
    pub(super) translations: Vec<RawTranslation>,
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub(super) struct RawTranslation {
    pub(super) iso_639_1: String,
    pub(super) iso_3166_1: String,
    pub(super) data: RawTranslationData,
}

#[derive(Debug, Default, Deserialize)]
pub(super) struct RawTranslationData {
    pub(super) overview: Option<String>,
    pub(super) tagline: Option<String>,
}
