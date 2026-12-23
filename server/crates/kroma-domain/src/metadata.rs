//! Resolved provider metadata entities (TMDB), part of the wire contract shared
//! with web/TV clients. The HTTP client that produces them lives in
//! `crate::infra::metadata`.

use serde::{Deserialize, Serialize};

use crate::ratings::{AgeRating, CountryRatings};

mod taste;

pub use taste::TasteFacts;

/// The saga TMDB files a film under, named in the metadata language. The id is
/// never 0 and the name never blank.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub struct MovieCollection {
    pub id: u64,
    pub name: String,
}

/// Provider metadata for one movie or show. Serialized to clients and
/// round-tripped through the DB's `metadata` JSON column (hence `Deserialize`).
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Metadata {
    // Always "tmdb"; a `&'static str` cannot be deserialized into.
    #[serde(skip_deserializing, default = "default_provider")]
    pub provider: &'static str,
    #[serde(rename = "tmdbId")]
    pub tmdb_id: u64,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub collection: Option<MovieCollection>,
    #[serde(rename = "imdbId", skip_serializing_if = "Option::is_none")]
    pub imdb_id: Option<String>,
    pub title: Option<String>,
    /// The title in the language it was made in, the same in every language.
    #[serde(
        rename = "originalTitle",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub original_title: Option<String>,
    /// The name the title sorts under, when it is not the one shown. Only a
    /// person or a `.nfo` file gives one.
    #[serde(rename = "sortTitle", default, skip_serializing_if = "Option::is_none")]
    pub sort_title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub tagline: Option<String>,
    pub overview: Option<String>,
    #[serde(rename = "releaseDate", skip_serializing_if = "Option::is_none")]
    pub release_date: Option<String>,
    pub genres: Vec<String>,
    // Parallel to `genres`: both come from one TMDB list and align by index.
    #[serde(
        rename = "tmdbGenreIds",
        default,
        skip_serializing_if = "Vec::is_empty"
    )]
    pub tmdb_genre_ids: Vec<u32>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub rating: Option<f32>,
    /// The provider's own spelling ("PG-13", "TV-MA", "12"), for the region the
    /// enrichment language asked for.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub certification: Option<String>,
    #[serde(rename = "posterUrl", skip_serializing_if = "Option::is_none")]
    pub poster_url: Option<String>,
    #[serde(rename = "backdropUrl", skip_serializing_if = "Option::is_none")]
    pub backdrop_url: Option<String>,
    #[serde(rename = "logoUrl", skip_serializing_if = "Option::is_none")]
    pub logo_url: Option<String>,
    // A local path, not a provider URL. TV shows only.
    #[serde(rename = "themeUrl", default, skip_serializing_if = "Option::is_none")]
    pub theme_url: Option<String>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub cast: Vec<CastMember>,
    // Directors first, then writers; TV creators folded in.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub crew: Vec<CrewMember>,
    /// The companies that made a film, or the networks that air a show.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub studios: Vec<String>,
    /// The countries that made the title: ISO 3166 codes from the provider,
    /// or what a person or a `.nfo` file wrote, a code or a name.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub countries: Vec<String>,
    /// The language the title was made in, as a language tag (`ja`).
    #[serde(
        rename = "originalLanguage",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub original_language: Option<String>,
    /// How long the title runs, in minutes, when a person or a `.nfo` file
    /// says: a film whole, a show one episode. Never the provider's: a
    /// film's page shows its file's length otherwise.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub runtime: Option<u32>,
    /// Free words that file the title. Only a person or a `.nfo` file gives
    /// them, never the provider.
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    pub tags: Vec<String>,
    // Internal: consumed by `build_doc` during enrichment, never persisted.
    #[serde(default, skip_serializing)]
    pub keywords: Vec<String>,
    // Internal: looks up the theme song, then dropped.
    #[serde(default, skip_serializing)]
    pub tvdb_id: Option<u64>,
    #[serde(rename = "tmdbUrl")]
    pub tmdb_url: String,
    /// Every country's label. Kept in the database blob and never sent to a
    /// client, so it is left out of `Serialize`: the blob writer adds it back.
    #[serde(default, skip_serializing)]
    pub ratings: CountryRatings,
    /// The rating a reader is shown, picked from `ratings`.
    #[serde(rename = "ageRating", default, skip_serializing_if = "Option::is_none")]
    pub age_rating: Option<AgeRating>,
    /// Kept in the database blob and never sent to a client, like `ratings`.
    #[serde(default, skip_serializing)]
    pub taste: TasteFacts,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CastMember {
    pub name: String,
    // None on every credit stored before the id was kept: those fold by name.
    #[serde(rename = "tmdbId", default, skip_serializing_if = "Option::is_none")]
    pub tmdb_id: Option<u64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub character: Option<String>,
    // A TMDB URL until `crate::image::localize` rewrites it to a local path.
    #[serde(
        rename = "profileUrl",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub profile_url: Option<String>,
}

/// The character each member of `core` plays according to `localized`, the same
/// cast fetched in another language: matched by TMDB person id, then by name,
/// never by position, since TMDB does not promise the two lists the same order.
/// Index-aligned to `core`, so a reader can zip it; empty when nothing matched,
/// so nothing is written and the reader keeps the core's own names.
pub fn characters_aligned(core: &[CastMember], localized: &[CastMember]) -> Vec<Option<String>> {
    let same = |member: &CastMember, other: &CastMember| match (member.tmdb_id, other.tmdb_id) {
        (Some(a), Some(b)) => a == b,
        _ => !member.name.is_empty() && other.name == member.name,
    };
    let aligned: Vec<Option<String>> = core
        .iter()
        .map(|member| {
            localized
                .iter()
                .find(|other| same(member, other))
                .and_then(|other| other.character.clone())
        })
        .collect();
    if aligned.iter().all(Option::is_none) {
        Vec::new()
    } else {
        aligned
    }
}

/// `job` is the TMDB job title (`"Director"`, `"Writer"`, `"Creator"`, …).
#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct CrewMember {
    pub name: String,
    #[serde(rename = "tmdbId", default, skip_serializing_if = "Option::is_none")]
    pub tmdb_id: Option<u64>,
    pub job: String,
    #[serde(
        rename = "profileUrl",
        default,
        skip_serializing_if = "Option::is_none"
    )]
    pub profile_url: Option<String>,
}

/// Not stored with a title's metadata: a person is not a library entity, so
/// this is resolved on demand and kept with the provider's other answers.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
pub struct PersonDetail {
    #[serde(rename = "tmdbId")]
    pub tmdb_id: u64,
    pub name: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub biography: Option<String>,
    // `YYYY-MM-DD`.
    #[serde(skip_serializing_if = "Option::is_none")]
    pub birthday: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub deathday: Option<String>,
    #[serde(rename = "placeOfBirth", skip_serializing_if = "Option::is_none")]
    pub place_of_birth: Option<String>,
    // TMDB's `known_for_department` (`"Acting"`, …), translated client-side.
    #[serde(rename = "knownFor", skip_serializing_if = "Option::is_none")]
    pub known_for: Option<String>,
    #[serde(rename = "profileUrl", skip_serializing_if = "Option::is_none")]
    pub profile_url: Option<String>,
    #[serde(rename = "tmdbUrl")]
    pub tmdb_url: String,
}

impl Metadata {
    /// A record that says nothing yet, for a title the provider never
    /// described but that has something to show: an episode's still, a summary
    /// written by hand.
    pub fn blank() -> Self {
        Self {
            provider: default_provider(),
            ..Self::default()
        }
    }
}

fn default_provider() -> &'static str {
    "tmdb"
}

/// The text embedded for one title. Ordered most- to least-discriminating so a
/// truncating tokenizer keeps the important parts.
pub fn build_doc(title: &str, year: Option<u32>, meta: &Metadata) -> String {
    let mut parts: Vec<String> = Vec::with_capacity(8);
    parts.push(title.to_string());
    if let Some(y) = year {
        parts.push(y.to_string());
    }
    if !meta.genres.is_empty() {
        let genres = meta.genres.join(" ");
        parts.push(genres.clone()); // repeat: genres dominate similarity
        parts.push(genres);
    }
    if !meta.keywords.is_empty() {
        parts.push(meta.keywords.join(" "));
    }
    for c in meta.cast.iter().take(6) {
        parts.push(c.name.clone());
    }
    if let Some(tagline) = &meta.tagline {
        parts.push(tagline.clone());
    }
    if let Some(overview) = &meta.overview {
        parts.push(overview.clone());
    }
    parts.join(". ")
}

pub use kroma_module_wire::{EpisodeInfo, MatchCandidate};

/// `GET /api/rematch/{kind}/{id}/candidates`: what was matched against, and the
/// ranked candidates to choose from.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct MatchCandidates {
    // The operator's query if they typed one, else the parsed filename title.
    pub query: String,
    // Parsed from the filename; what scoring compares against.
    pub year: Option<u32>,
    pub current_tmdb_id: Option<u64>,
    // The current match was chosen by an operator, not resolved automatically.
    pub pinned: bool,
    pub results: Vec<MatchCandidate>,
}

#[cfg(test)]
mod tests {
    #[test]
    fn a_character_follows_its_person_not_its_row() {
        let member = |name: &str, id: Option<u64>, character: Option<&str>| super::CastMember {
            name: name.into(),
            tmdb_id: id,
            character: character.map(String::from),
            profile_url: None,
        };
        let core = vec![
            member("Tom Hanks", Some(31), Some("Woody")),
            member("Tim Allen", Some(12898), Some("Buzz")),
            member("Joan Cusack", None, Some("Jessie")),
        ];
        let localized = vec![
            member("Joan Cusack", None, Some("Jessie (voix)")),
            member("Tim Allen", Some(12898), Some("Buzz (voix)")),
            member("Tom Hanks", Some(31), Some("Woody (voix)")),
            member("Someone New", Some(7), Some("Extra")),
        ];

        let aligned = super::characters_aligned(&core, &localized);

        assert_eq!(
            aligned,
            vec![
                Some("Woody (voix)".to_string()),
                Some("Buzz (voix)".to_string()),
                Some("Jessie (voix)".to_string()),
            ]
        );
        assert!(
            super::characters_aligned(&core, &[member("Nobody", Some(1), Some("X"))]).is_empty()
        );
    }

    use super::*;

    fn cast(name: &str) -> CastMember {
        CastMember {
            name: name.into(),
            tmdb_id: None,
            character: None,
            profile_url: None,
        }
    }

    fn metadata() -> Metadata {
        Metadata {
            provider: default_provider(),
            tmdb_id: 603,
            collection: None,
            imdb_id: None,
            title: Some("The Matrix".into()),
            original_title: None,
            sort_title: None,
            tagline: None,
            overview: None,
            release_date: None,
            genres: Vec::new(),
            tmdb_genre_ids: Vec::new(),
            rating: None,
            certification: None,
            poster_url: None,
            backdrop_url: None,
            logo_url: None,
            theme_url: None,
            cast: Vec::new(),
            crew: Vec::new(),
            studios: Vec::new(),
            countries: Vec::new(),
            original_language: None,
            runtime: None,
            tags: Vec::new(),
            keywords: Vec::new(),
            tvdb_id: None,
            tmdb_url: "https://themoviedb.org/movie/603".into(),
            ratings: Default::default(),
            age_rating: None,
            taste: TasteFacts::default(),
        }
    }

    #[test]
    fn the_genre_ids_serialize_under_their_provider_qualified_wire_name() {
        let meta = Metadata {
            genres: vec!["Science Fiction".into()],
            tmdb_genre_ids: vec![878],
            ..metadata()
        };

        let json = serde_json::to_value(&meta).unwrap();

        assert_eq!(json["tmdbGenreIds"], serde_json::json!([878]));
        assert_eq!(json["genres"], serde_json::json!(["Science Fiction"]));
    }

    #[test]
    fn a_title_with_no_genre_ids_omits_them_from_the_blob() {
        let json = serde_json::to_value(metadata()).unwrap();

        assert!(json.get("tmdbGenreIds").is_none());
    }

    #[test]
    fn a_blob_stored_before_the_genre_ids_deserializes_without_them() {
        let stored = r#"{"tmdbId":603,"title":"Dune","overview":null,
            "genres":["Science Fiction"],"tmdbUrl":"https://themoviedb.org/movie/603"}"#;

        let meta: Metadata = serde_json::from_str(stored).unwrap();

        assert_eq!(meta.genres, vec!["Science Fiction".to_string()]);
        assert!(meta.tmdb_genre_ids.is_empty());
    }

    #[test]
    fn the_age_rating_survives_a_blob_round_trip_under_its_own_name() {
        let meta = Metadata {
            certification: Some("PG-13".into()),
            ..metadata()
        };

        let json = serde_json::to_value(&meta).unwrap();

        assert_eq!(json["certification"], serde_json::json!("PG-13"));
        assert_eq!(
            serde_json::from_value::<Metadata>(json)
                .unwrap()
                .certification,
            Some("PG-13".to_string())
        );
    }

    #[test]
    fn a_blob_stored_before_the_age_rating_reads_as_having_none() {
        let stored = r#"{"tmdbId":603,"title":"Dune","overview":null,"genres":[],
            "tmdbUrl":"https://themoviedb.org/movie/603"}"#;

        let meta: Metadata = serde_json::from_str(stored).unwrap();

        assert!(meta.certification.is_none());
    }

    #[test]
    fn the_embedded_doc_carries_every_discriminating_field_in_order() {
        let meta = Metadata {
            genres: vec!["Science Fiction".into(), "Action".into()],
            keywords: vec!["dystopia".into(), "simulation".into()],
            cast: vec![cast("Keanu Reeves"), cast("Carrie-Anne Moss")],
            tagline: Some("Welcome to the Real World".into()),
            overview: Some("A hacker learns the truth.".into()),
            ..metadata()
        };
        assert_eq!(
            build_doc("The Matrix", Some(1999), &meta),
            "The Matrix. 1999. \
             Science Fiction Action. Science Fiction Action. \
             dystopia simulation. \
             Keanu Reeves. Carrie-Anne Moss. \
             Welcome to the Real World. \
             A hacker learns the truth."
        );
    }

    #[test]
    fn the_embedded_doc_keeps_only_the_first_six_cast_members() {
        let meta = Metadata {
            cast: (1..=8).map(|n| cast(&format!("Actor {n}"))).collect(),
            ..metadata()
        };
        let doc = build_doc("Ensemble", None, &meta);
        assert!(doc.contains("Actor 6"), "{doc}");
        assert!(!doc.contains("Actor 7"), "{doc}");
    }

    #[test]
    fn an_empty_metadata_embeds_as_the_title_alone() {
        assert_eq!(build_doc("Untitled", None, &metadata()), "Untitled");
    }
}
