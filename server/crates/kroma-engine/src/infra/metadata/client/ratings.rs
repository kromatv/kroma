//! What the gates and the recommender weigh a title by, asked for by itself:
//! every country's age rating, the title's genres (ACCT-157, ACCT-183), its
//! studios, the countries and the language it was made in, its taste facts
//! and the collection it belongs to.

use crate::domain::CountryRatings;
use crate::domain::metadata::{MovieCollection, TasteFacts};

use super::super::common::studios_of;
use super::details_json::{Details, origin_of};
use super::taste::{APPEND, take_collection, taste_of};
use super::{Target, api, tmdb_json};

/// Every country's label for a title, its genres in the language they were
/// asked in, names and TMDB ids aligned by index, its studios, the countries
/// and the language it was made in, its taste facts and its collection when
/// TMDB names it.
#[derive(Debug, Default)]
pub struct TitleFacts {
    pub ratings: CountryRatings,
    pub genres: Vec<String>,
    pub genre_ids: Vec<u32>,
    pub studios: Vec<String>,
    pub countries: Vec<String>,
    pub original_language: Option<String>,
    pub taste: TasteFacts,
    pub collection: Option<MovieCollection>,
}

/// [`TitleFacts`] for the film or show `id`, genres named in `language`, in
/// one request. `None` when TMDB did not answer.
pub fn facts_by_id(
    api_key: &str,
    target: Target,
    (id, language): (u64, &str),
) -> Option<TitleFacts> {
    let url = format!("{}/{}/{id}", api(), target.detail_path());
    let params = [
        ("language", language.to_string()),
        (
            "append_to_response",
            format!("{APPEND},{}", target.certification_append()),
        ),
    ];
    let mut details: Details = tmdb_json("metadata.ratings", &url, api_key, &params).ok()?;
    let taste = taste_of(&mut details);
    let collection = take_collection(&mut details);
    let ratings = every_rating(&mut details);
    let (countries, original_language) = origin_of(&mut details);
    Some(TitleFacts {
        ratings,
        genre_ids: details.genres.iter().map(|genre| genre.id).collect(),
        genres: details.genres.into_iter().map(|genre| genre.name).collect(),
        studios: studios_of(details.production_companies, details.networks),
        countries,
        original_language,
        taste,
        collection,
    })
}

fn every_rating(details: &mut Details) -> CountryRatings {
    let block = details
        .release_dates
        .take()
        .or(details.content_ratings.take());
    block.map(|block| block.every_country()).unwrap_or_default()
}
