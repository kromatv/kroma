//! TMDB *person* lookup: the biography, life facts and filmography behind a
//! name in a title's cast or crew, for the person page.
//!
//! A person is not a library entity - there is no row to enrich - so this
//! resolves on demand. A credit that kept the provider's person id goes
//! straight to `person/{id}`; one stored before that is searched by name
//! (`search/person`), which cannot tell two people of one name apart. One
//! answer holds the whole page.

use std::cmp::Reverse;

use anyhow::{anyhow, Result};
use serde::de::DeserializeOwned;
use serde::{Deserialize, Serialize};

use kroma_domain::PersonDetail;

use crate::db::Pool;

use super::answers::{kept, Kept};
use super::client::{api, tmdb_json, IMG};

mod listing;

const FRESH_FOR_MS: i64 = 24 * 60 * 60_000;

/// A single TMDB credit for the filmography fallback.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct TmdbCredit {
    #[serde(rename = "tmdbId")]
    pub tmdb_id: u64,
    pub title: String,
    /// "movie" or "tv".
    #[serde(rename = "mediaType")]
    pub media_type: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub year: Option<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[serde(rename = "posterUrl")]
    pub poster_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[serde(rename = "backdropUrl")]
    pub backdrop_url: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub overview: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[serde(rename = "character")]
    pub character: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    #[serde(rename = "job")]
    pub job: Option<String>,
}

/// What TMDB says about one person. `credits` is their combined movie and TV
/// work, newest first: a title they are in twice (cast and crew) kept once as
/// cast, one they held several jobs on kept once under the most notable, and no
/// thank-you credit.
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct PersonPage {
    pub person: PersonDetail,
    pub credits: Vec<TmdbCredit>,
}

/// One person to look up with the TMDB key `api_key`: by `tmdb_id`, or by
/// `name` when no credit carried one.
#[derive(Debug, Clone)]
pub struct PersonAsk {
    pub api_key: String,
    pub language: String,
    pub name: String,
    pub tmdb_id: Option<u64>,
}

/// The page of the person `ask` names, kept between asks: fresh for a day, past
/// that answered as it is and read again behind. A biography missing in the
/// asked language is the English one. `None` when TMDB knows nobody by that
/// name, or did not answer and nothing is kept.
///
/// Blocking on a miss: call it from a blocking context.
pub fn kept_page(pool: &Pool, ask: PersonAsk) -> Option<PersonPage> {
    let key = key(&ask);
    let kept_under = Kept {
        key: &key,
        fresh_ms: FRESH_FOR_MS,
    };
    kept(pool, &kept_under, move || page(&ask)).ok().flatten()
}

fn key(ask: &PersonAsk) -> String {
    match ask.tmdb_id {
        Some(id) => format!("person:{id}:{}", ask.language),
        None => format!("person:{}:{}", ask.name.to_lowercase(), ask.language),
    }
}

fn page(ask: &PersonAsk) -> Result<Option<PersonPage>> {
    let id = match ask.tmdb_id {
        Some(id) => Some(id),
        None => best_id(ask)?,
    };
    id.map(|id| page_of(ask, id)).transpose()
}

fn page_of(ask: &PersonAsk, id: u64) -> Result<PersonPage> {
    let appended = ("append_to_response", "combined_credits,translations");
    let raw: RawPerson = asked(ask, &format!("person/{id}"), appended)?;
    Ok(PersonPage {
        credits: listing::merged(&raw.combined_credits),
        person: detail_from(raw),
    })
}

fn asked<T: DeserializeOwned>(ask: &PersonAsk, path: &str, by: (&str, &str)) -> Result<T> {
    let params = [("language", ask.language.clone()), (by.0, by.1.to_owned())];
    let url = format!("{}/{path}", api());
    tmdb_json("metadata.person", &url, &ask.api_key, &params)
        .map_err(|()| anyhow!("TMDB did not answer"))
}

fn listing_order(credit: &TmdbCredit) -> (bool, Reverse<Option<u32>>) {
    let as_themselves = credit.job.is_none() && is_appearance(credit.character.as_deref());
    (as_themselves, Reverse(credit.year))
}

fn is_appearance(character: Option<&str>) -> bool {
    let character = character.unwrap_or_default().trim().to_lowercase();
    let first = character
        .split(|c: char| !c.is_alphabetic())
        .next()
        .unwrap_or_default();
    matches!(first, "" | "self" | "himself" | "herself" | "themselves")
}

fn credit_from(c: &RawCredit, role: &str) -> TmdbCredit {
    let title = c
        .title
        .clone()
        .or_else(|| c.name.clone())
        .unwrap_or_default();
    let date = c.release_date.as_deref().or(c.first_air_date.as_deref());
    let year = date
        .and_then(|d| d.get(0..4))
        .and_then(|y| y.parse::<u32>().ok());
    let poster = c.poster_path.as_deref().map(|p| format!("{IMG}/w342{p}"));
    let backdrop = c.backdrop_path.as_deref().map(|p| format!("{IMG}/w780{p}"));
    let character = if role == "cast" {
        c.character.clone()
    } else {
        None
    };
    let job = if role == "crew" { c.job.clone() } else { None };
    TmdbCredit {
        tmdb_id: c.id,
        title,
        media_type: c.media_type.clone(),
        year,
        poster_url: poster,
        backdrop_url: backdrop,
        overview: c.overview.clone().filter(|s| !s.is_empty()),
        character,
        job,
    }
}

// TMDB orders `search/person` by popularity, which is the right tie-break
// between two actors of the same name but the wrong answer when a more
// famous person merely *contains* the query, so an exact (case-insensitive)
// name match always wins first.
fn best_id(ask: &PersonAsk) -> Result<Option<u64>> {
    let page: SearchResp = asked(ask, "search/person", ("query", &ask.name))?;
    let exact = page
        .results
        .iter()
        .find(|r| r.name.eq_ignore_ascii_case(&ask.name));
    Ok(exact.or_else(|| page.results.first()).map(|r| r.id))
}

// Blank strings are TMDB's way of saying "unknown", so they are normalized to
// `None` here rather than at every call site.
fn detail_from(raw: RawPerson) -> PersonDetail {
    PersonDetail {
        tmdb_id: raw.id,
        name: raw.name,
        biography: text(raw.biography).or_else(|| english_biography(raw.translations)),
        birthday: text(raw.birthday),
        deathday: text(raw.deathday),
        place_of_birth: text(raw.place_of_birth),
        known_for: text(raw.known_for_department),
        profile_url: text(raw.profile_path).map(|p| format!("{IMG}/w342{p}")),
        tmdb_url: format!("https://www.themoviedb.org/person/{}", raw.id),
    }
}

fn english_biography(translations: Translations) -> Option<String> {
    let mut english = translations
        .translations
        .into_iter()
        .filter(|t| t.iso_639_1 == "en");
    english.find_map(|t| text(t.data.biography))
}

fn text(value: Option<String>) -> Option<String> {
    value
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
}

#[derive(Debug, Deserialize)]
struct SearchResp {
    #[serde(default)]
    results: Vec<SearchHit>,
}

#[derive(Debug, Deserialize)]
struct SearchHit {
    id: u64,
    #[serde(default)]
    name: String,
}

#[derive(Debug, Deserialize)]
struct RawPerson {
    id: u64,
    #[serde(default)]
    name: String,
    #[serde(default)]
    biography: Option<String>,
    #[serde(default)]
    birthday: Option<String>,
    #[serde(default)]
    deathday: Option<String>,
    #[serde(default)]
    place_of_birth: Option<String>,
    #[serde(default)]
    known_for_department: Option<String>,
    #[serde(default)]
    profile_path: Option<String>,
    #[serde(default)]
    combined_credits: CombinedCredits,
    #[serde(default)]
    translations: Translations,
}

#[derive(Debug, Default, Deserialize)]
struct Translations {
    #[serde(default)]
    translations: Vec<Translation>,
}

#[derive(Debug, Deserialize)]
struct Translation {
    #[serde(default)]
    iso_639_1: String,
    #[serde(default)]
    data: TranslatedPerson,
}

#[derive(Debug, Default, Deserialize)]
struct TranslatedPerson {
    #[serde(default)]
    biography: Option<String>,
}

#[derive(Debug, Default, Deserialize)]
struct CombinedCredits {
    #[serde(default)]
    cast: Vec<RawCredit>,
    #[serde(default)]
    crew: Vec<RawCredit>,
}

#[derive(Debug, Deserialize)]
struct RawCredit {
    id: u64,
    #[serde(default)]
    title: Option<String>,
    #[serde(default)]
    name: Option<String>,
    #[serde(default, rename = "media_type")]
    media_type: String,
    #[serde(default)]
    character: Option<String>,
    #[serde(default)]
    job: Option<String>,
    #[serde(default, rename = "release_date")]
    release_date: Option<String>,
    #[serde(default, rename = "first_air_date")]
    first_air_date: Option<String>,
    #[serde(default)]
    overview: Option<String>,
    #[serde(default, rename = "poster_path")]
    poster_path: Option<String>,
    #[serde(default, rename = "backdrop_path")]
    backdrop_path: Option<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    use kroma_db::testing::temp_pool;
    use kroma_requests::testing::FakeTmdb;
    use serde_json::json;

    #[test]
    fn a_guest_spot_is_an_appearance_and_a_part_is_not() {
        assert!(is_appearance(None));
        assert!(is_appearance(Some("")));
        assert!(is_appearance(Some("Self")));
        assert!(is_appearance(Some("Self - Guest")));
        assert!(is_appearance(Some("Herself")));
        assert!(!is_appearance(Some("Galadriel")));
        assert!(!is_appearance(Some("Selfridge")));
    }

    #[test]
    fn blank_provider_fields_become_none() {
        assert_eq!(text(Some("  ".into())), None);
        assert_eq!(
            text(Some(" Paris, France ".into())),
            Some("Paris, France".into())
        );
        assert_eq!(text(None), None);
    }

    fn played(title: &str, year: Option<u32>, character: &str) -> TmdbCredit {
        TmdbCredit {
            tmdb_id: 1,
            title: title.into(),
            media_type: "movie".into(),
            year,
            poster_url: None,
            backdrop_url: None,
            overview: None,
            character: Some(character.into()),
            job: None,
        }
    }

    fn worked(title: &str, year: Option<u32>, job: &str) -> TmdbCredit {
        TmdbCredit {
            character: None,
            job: Some(job.into()),
            ..played(title, year, "")
        }
    }

    #[test]
    fn a_persons_own_work_lists_before_their_appearances_as_themselves() {
        let mut credits = [
            played("The Making of Dune", Some(2026), "Self"),
            played("Prisoners", Some(2013), "Detective Loki"),
            worked("Untitled", None, "Director"),
            worked("Dune", Some(2021), "Director"),
            played("Lucid Dreams", Some(2014), "Himself"),
        ];

        credits.sort_by_key(listing_order);

        let titles: Vec<&str> = credits.iter().map(|c| c.title.as_str()).collect();
        assert_eq!(
            titles,
            [
                "Dune",
                "Prisoners",
                "Untitled",
                "The Making of Dune",
                "Lucid Dreams"
            ]
        );
    }

    #[test]
    fn a_credit_carries_the_art_sizes_a_search_hit_does() {
        let raw: RawCredit = serde_json::from_str(
            r#"{"id":438631,"title":"Dune","media_type":"movie","release_date":"2021-09-15",
                "poster_path":"/p.jpg","backdrop_path":"/b.jpg"}"#,
        )
        .expect("valid credit JSON");

        let credit = credit_from(&raw, "crew");

        assert_eq!(credit.poster_url, Some(format!("{IMG}/w342/p.jpg")));
        assert_eq!(credit.backdrop_url, Some(format!("{IMG}/w780/b.jpg")));
    }

    fn ask(tmdb_id: Option<u64>, name: &str) -> PersonAsk {
        PersonAsk {
            api_key: "key".into(),
            language: "fr-FR".into(),
            name: name.into(),
            tmdb_id,
        }
    }

    fn ana(biography: &str) -> serde_json::Value {
        json!({
            "id": 224513, "name": "Ana de Armas", "biography": biography, "birthday": "1988-04-30",
            "deathday": null, "place_of_birth": " Havana, Cuba ", "known_for_department": "Acting",
            "profile_path": "/ap.jpg",
            "combined_credits": { "cast": [
                { "id": 335984, "title": "Blade Runner 2049", "media_type": "movie", "character": "Joi" }
            ] },
            "translations": { "translations": [
                { "iso_639_1": "es", "data": { "biography": "Actriz cubana." } },
                { "iso_639_1": "en", "data": { "biography": "" } },
                { "iso_639_1": "en", "data": { "biography": "A Cuban actress." } }
            ] }
        })
    }

    #[test]
    fn one_answer_holds_the_whole_page_and_is_asked_for_once() {
        let tmdb = FakeTmdb::start(|_| (200, ana("Actrice cubaine.")));
        let pool = temp_pool("person-kept");
        kept_page(&pool, ask(Some(224513), "Ana de Armas")).unwrap();

        let page = kept_page(&pool, ask(Some(224513), "Ana de Armas")).unwrap();

        assert_eq!(page.person.biography.as_deref(), Some("Actrice cubaine."));
        assert_eq!(page.person.place_of_birth.as_deref(), Some("Havana, Cuba"));
        assert_eq!(page.person.deathday, None);
        assert_eq!(page.person.profile_url, Some(format!("{IMG}/w342/ap.jpg")));
        assert_eq!(page.credits[0].character.as_deref(), Some("Joi"));
        assert_eq!(tmdb.requests().len(), 1);
    }

    #[test]
    fn a_biography_the_language_lacks_is_the_english_one() {
        let _tmdb = FakeTmdb::start(|_| (200, ana("")));
        let pool = temp_pool("person-english");

        let page = kept_page(&pool, ask(Some(224513), "Ana de Armas")).unwrap();

        assert_eq!(page.person.biography.as_deref(), Some("A Cuban actress."));
    }

    #[test]
    fn a_credit_without_an_id_is_searched_for_and_an_exact_name_wins() {
        let tmdb = FakeTmdb::start(|path| match path {
            "/search/person" => (
                200,
                json!({ "results": [
                    { "id": 1, "name": "Ana de Armas Caso" },
                    { "id": 224513, "name": "ana de armas" }
                ] }),
            ),
            "/person/224513" => (200, ana("Actrice cubaine.")),
            _ => (404, json!({})),
        });
        let pool = temp_pool("person-search");

        let page = kept_page(&pool, ask(None, "Ana de Armas")).unwrap();

        assert_eq!(page.person.tmdb_id, 224513);
        assert!(tmdb.requests()[0].contains("query=Ana"));
    }

    #[test]
    fn a_name_tmdb_does_not_know_is_not_searched_for_again() {
        let tmdb = FakeTmdb::start(|_| (200, json!({ "results": [] })));
        let pool = temp_pool("person-nobody");

        let first = kept_page(&pool, ask(None, "Nobody"));
        let again = kept_page(&pool, ask(None, "Nobody"));

        assert!(first.is_none() && again.is_none());
        assert_eq!(tmdb.requests().len(), 1);
    }

    #[test]
    fn a_person_tmdb_did_not_answer_for_is_asked_for_again() {
        let tmdb = FakeTmdb::start(|_| (500, json!({})));
        let pool = temp_pool("person-failed");

        let first = kept_page(&pool, ask(Some(224513), "Ana de Armas"));
        let again = kept_page(&pool, ask(Some(224513), "Ana de Armas"));

        assert!(first.is_none() && again.is_none());
        assert_eq!(tmdb.requests().len(), 2);
    }
}
