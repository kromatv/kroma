//! Raw TMDB detail-endpoint JSON shapes, and the two picks that read nothing
//! but them. The fetch and the JSON->domain mapping live in [`super::details`].

use serde::Deserialize;

use super::super::certifications::Certifications;
use super::super::common::{Company, RawCreatedBy, RawCredits};
use super::super::images::drawn;
use super::MAX_KEYWORDS;

#[derive(Debug, Deserialize)]
pub(super) struct Details {
    pub(super) id: u64,
    pub(super) title: Option<String>, // movies
    pub(super) name: Option<String>,  // shows
    pub(super) original_title: Option<String>,
    pub(super) original_name: Option<String>,
    pub(super) overview: Option<String>,
    pub(super) tagline: Option<String>,
    pub(super) release_date: Option<String>,   // movies
    pub(super) first_air_date: Option<String>, // shows
    pub(super) vote_average: Option<f32>,
    pub(super) vote_count: Option<u32>,
    pub(super) belongs_to_collection: Option<CollectionReference>, // movies
    pub(super) recommendations: Option<References>,
    pub(super) poster_path: Option<String>,
    pub(super) backdrop_path: Option<String>,
    #[serde(default)]
    pub(super) genres: Vec<Genre>,
    #[serde(default)]
    pub(super) production_companies: Vec<Company>, // movies and shows
    #[serde(default)]
    pub(super) networks: Vec<Company>, // shows
    #[serde(default)]
    pub(super) production_countries: Vec<CountryReference>,
    #[serde(default)]
    pub(super) origin_country: Vec<String>,
    pub(super) original_language: Option<String>,
    pub(super) imdb_id: Option<String>, // present on movie details
    pub(super) external_ids: Option<ExternalIds>, // appended (carries imdb_id for shows)
    pub(super) credits: Option<RawCredits>, // appended (cast + crew)
    #[serde(default)]
    pub(super) created_by: Vec<RawCreatedBy>, // TV series creators (top-level on show details)
    pub(super) images: Option<Images>,  // appended (logos)
    pub(super) keywords: Option<Keywords>, // appended (thematic tags)
    pub(super) release_dates: Option<Certifications>, // appended (movie age ratings)
    pub(super) content_ratings: Option<Certifications>, // appended (show age ratings)
}

#[derive(Debug, Default, Deserialize)]
#[serde(default)]
pub(super) struct Keywords {
    pub(super) keywords: Vec<KeywordEntry>,
    pub(super) results: Vec<KeywordEntry>,
}

#[derive(Debug, Deserialize)]
pub(super) struct KeywordEntry {
    #[serde(default)]
    pub(super) name: String,
}

pub(super) fn collect_keywords(k: Keywords) -> Vec<String> {
    k.keywords
        .into_iter()
        .chain(k.results)
        .map(|e| e.name)
        .filter(|n| !n.is_empty())
        .take(MAX_KEYWORDS)
        .collect()
}

#[derive(Debug, Deserialize)]
pub(super) struct CollectionReference {
    pub(super) id: u64,
    pub(super) name: Option<String>,
}

#[derive(Debug, Deserialize)]
pub(super) struct Reference {
    pub(super) id: u64,
}

#[derive(Debug, Deserialize)]
pub(super) struct CountryReference {
    pub(super) iso_3166_1: String,
}

pub(super) fn origin_of(details: &mut Details) -> (Vec<String>, Option<String>) {
    let made = std::mem::take(&mut details.production_countries);
    let made: Vec<String> = made.into_iter().map(|country| country.iso_3166_1).collect();
    let countries = if made.is_empty() {
        std::mem::take(&mut details.origin_country)
    } else {
        made
    };
    let language = details
        .original_language
        .take()
        .filter(|tag| !tag.is_empty());
    (countries, language)
}

#[derive(Debug, Deserialize)]
pub(super) struct References {
    #[serde(default)]
    pub(super) results: Vec<Reference>,
}

#[derive(Debug, Deserialize)]
pub(super) struct Genre {
    pub(super) id: u32,
    pub(super) name: String,
}

#[derive(Debug, Deserialize)]
pub(super) struct Images {
    #[serde(default)]
    pub(super) logos: Vec<ImageEntry>,
}

#[derive(Debug, Deserialize)]
pub(super) struct ImageEntry {
    pub(super) file_path: Option<String>,
    #[serde(rename = "iso_639_1")]
    pub(super) lang: Option<String>,
    pub(super) vote_average: Option<f32>,
}

// Best title logo `file_path`: a PNG, or the PNG drawn of an SVG, preferring the
// configured language, then English, then language-neutral; ties broken by TMDB vote.
pub(super) fn pick_logo(logos: &[ImageEntry], lang2: &str) -> Option<String> {
    let rank = |l: &ImageEntry| -> u8 {
        match l.lang.as_deref() {
            Some(x) if x == lang2 => 0,
            Some("en") => 1,
            None | Some("") => 2,
            _ => 3,
        }
    };
    logos
        .iter()
        .filter(|l| {
            l.file_path
                .as_deref()
                .is_some_and(|p| p.ends_with(".png") || p.ends_with(".svg"))
        })
        .min_by(|a, b| {
            rank(a).cmp(&rank(b)).then(
                b.vote_average
                    .unwrap_or(0.0)
                    .partial_cmp(&a.vote_average.unwrap_or(0.0))
                    .unwrap_or(std::cmp::Ordering::Equal),
            )
        })
        .and_then(|l| l.file_path.as_deref().map(drawn))
}

#[derive(Debug, Deserialize)]
pub(super) struct ExternalIds {
    pub(super) imdb_id: Option<String>,
    pub(super) tvdb_id: Option<u64>, // present on TV external_ids; absent for movies
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn parses_movie_details() {
        let raw = r#"{
            "id": 542178,
            "title": "The French Dispatch",
            "tagline": "Read all about it.",
            "overview": "A love letter to journalists.",
            "release_date": "2021-10-21",
            "vote_average": 7.4,
            "poster_path": "/poster.jpg",
            "backdrop_path": "/back.jpg",
            "genres": [{"id": 35, "name": "Comedy"}, {"id": 18, "name": "Drama"}],
            "imdb_id": "tt8847712",
            "external_ids": {"imdb_id": "tt8847712"}
        }"#;
        let d: Details = serde_json::from_str(raw).unwrap();
        assert_eq!(d.id, 542178);
        assert_eq!(d.title.as_deref(), Some("The French Dispatch"));
        assert_eq!(d.imdb_id.as_deref(), Some("tt8847712"));
        assert_eq!(d.genres.len(), 2);
        assert_eq!(d.vote_average, Some(7.4));
    }

    #[test]
    fn parses_tv_details_with_external_ids() {
        let raw = r#"{
            "id": 1399,
            "name": "Game of Thrones",
            "overview": "Seven noble families fight.",
            "first_air_date": "2011-04-17",
            "vote_average": 8.4,
            "poster_path": "/got.jpg",
            "genres": [{"id": 10765, "name": "Sci-Fi & Fantasy"}],
            "external_ids": {"imdb_id": "tt0944947"}
        }"#;
        let d: Details = serde_json::from_str(raw).unwrap();
        assert_eq!(d.name.as_deref(), Some("Game of Thrones"));
        assert!(d.title.is_none());
        assert_eq!(
            d.external_ids.and_then(|e| e.imdb_id).as_deref(),
            Some("tt0944947")
        );
    }

    #[test]
    fn parses_appended_credits() {
        let raw = r#"{
            "id": 1,
            "title": "X",
            "credits": {
                "cast": [
                    {"name": "Bravo", "character": "B", "order": 1},
                    {"name": "Alpha", "character": "A", "order": 0},
                    {"name": "NoChar", "character": "", "order": 2}
                ]
            }
        }"#;
        let d: Details = serde_json::from_str(raw).unwrap();
        let mut cast = d.credits.unwrap().cast;
        cast.sort_by_key(|m| m.order.unwrap_or(u32::MAX));
        assert_eq!(cast[0].name, "Alpha");
        assert_eq!(cast[0].character.as_deref(), Some("A"));
        assert_eq!(cast[2].character.as_deref(), Some(""));
    }

    #[test]
    fn collects_movie_and_tv_keywords() {
        let movie: Keywords = serde_json::from_str(
            r#"{"keywords":[{"id":1,"name":"road movie"},{"id":2,"name":"summer"}]}"#,
        )
        .unwrap();
        assert_eq!(collect_keywords(movie), vec!["road movie", "summer"]);
        let tv: Keywords =
            serde_json::from_str(r#"{"results":[{"id":3,"name":"dystopia"}]}"#).unwrap();
        assert_eq!(collect_keywords(tv), vec!["dystopia"]);
    }

    #[test]
    fn a_logo_drawn_as_an_svg_is_picked_as_the_png_of_it() {
        let images: Images = serde_json::from_str(
            r#"{"logos":[
                {"file_path":"/en.png","iso_639_1":"en"},
                {"file_path":"/fr.svg","iso_639_1":"fr"},
                {"file_path":"/fr.webp","iso_639_1":"fr"}
            ]}"#,
        )
        .unwrap();

        assert_eq!(pick_logo(&images.logos, "fr").as_deref(), Some("/fr.png"));
        assert_eq!(pick_logo(&images.logos, "en").as_deref(), Some("/en.png"));
    }

    #[test]
    fn a_logo_in_no_language_is_picked_over_one_in_a_third() {
        let images: Images = serde_json::from_str(
            r#"{"logos":[
                {"file_path":"/de.png","iso_639_1":"de","vote_average":9.0},
                {"file_path":"/blank.png","iso_639_1":""},
                {"file_path":"/none.png","iso_639_1":null,"vote_average":5.0}
            ]}"#,
        )
        .unwrap();

        assert_eq!(pick_logo(&images.logos, "fr").as_deref(), Some("/none.png"));
    }
}
