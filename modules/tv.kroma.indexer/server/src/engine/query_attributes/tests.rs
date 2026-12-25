use super::super::build_requests;
use super::super::test_support::{build_def, cfg};
use super::*;

fn echoing_def() -> Definition {
    build_def(
        r#"
id: t
name: T
caps:
  modes:
    search: [q]
    tv-search: [q, season, ep, tmdbid]
search:
  paths:
    - path: "/s"
  inputs:
    type: "{{ .Query.Type }}"
    tmdb: "{{ .Query.TMDBID }}"
    season: "{{ .Query.Season }}"
    ep: "{{ .Query.Ep }}"
    episode: "{{ .Query.Episode }}"
    imdb: "{{ .Query.IMDBID }}"
    imdbshort: "{{ .Query.IMDBIDShort }}"
    year: "{{ .Query.Year }}"
  rows:
    selector: "tr"
"#,
    )
}

fn echoed(query: &Query) -> std::collections::HashMap<String, String> {
    let reqs = build_requests(&echoing_def(), &cfg("https://site.to/"), query, &[]);
    reqs[0].inputs.iter().cloned().collect()
}

#[test]
fn an_episode_query_sets_both_spellings_of_the_episode_variable() {
    // Cardigann definitions in the wild use `.Query.Ep` and `.Query.Episode`
    // interchangeably; a definition that reads the one we did not set builds
    // a URL with an empty episode and searches the whole season.
    let vars = echoed(&Query::Episode {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 2,
        episode: 7,
    });
    assert_eq!(vars.get("type").map(String::as_str), Some("tvsearch"));
    assert_eq!(vars.get("tmdb").map(String::as_str), Some("1396"));
    assert_eq!(vars.get("season").map(String::as_str), Some("2"));
    assert_eq!(vars.get("ep").map(String::as_str), Some("7"));
    assert_eq!(vars.get("episode").map(String::as_str), Some("7"));
}

#[test]
fn a_season_query_sets_no_episode_at_all() {
    let vars = echoed(&Query::Season {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 2,
    });
    assert_eq!(vars.get("type").map(String::as_str), Some("tvsearch"));
    assert_eq!(vars.get("season").map(String::as_str), Some("2"));
    assert_eq!(vars.get("ep").map(String::as_str), Some(""));
    assert_eq!(vars.get("episode").map(String::as_str), Some(""));
}

#[test]
fn a_movie_query_carries_both_imdb_spellings_and_the_year() {
    let vars = echoed(&Query::Movie {
        tmdb_id: Some(603),
        imdb_id: Some("0133093".into()),
        title: "The Matrix".into(),
        year: Some(1999),
    });
    assert_eq!(vars.get("type").map(String::as_str), Some("movie"));
    assert_eq!(
        vars.get("imdb").map(String::as_str),
        Some("tt0133093"),
        "prefixed"
    );
    assert_eq!(
        vars.get("imdbshort").map(String::as_str),
        Some("0133093"),
        "bare"
    );
    assert_eq!(vars.get("year").map(String::as_str), Some("1999"));
    assert_eq!(vars.get("season").map(String::as_str), Some(""));
}

#[test]
fn an_imdb_id_that_already_has_its_prefix_is_not_doubled() {
    let vars = echoed(&Query::Movie {
        tmdb_id: None,
        imdb_id: Some("tt0133093".into()),
        title: "The Matrix".into(),
        year: None,
    });
    assert_eq!(vars.get("imdb").map(String::as_str), Some("tt0133093"));
    assert_eq!(vars.get("imdbshort").map(String::as_str), Some("0133093"));
}

#[test]
fn the_words_are_given_when_no_id_says_what_is_looked_for() {
    let words = |query: &Query| query_attributes(query).remove("Q");
    let film = |imdb_id: Option<&str>| Query::Movie {
        tmdb_id: Some(603),
        imdb_id: imdb_id.map(str::to_string),
        title: "The Matrix".into(),
        year: Some(1999),
    };
    let episode = Query::Episode {
        tmdb_id: None,
        title: "Breaking Bad".into(),
        season: 2,
        episode: 7,
    };

    assert_eq!(words(&film(None)).as_deref(), Some("The Matrix 1999"));
    assert_eq!(words(&film(Some("tt0133093"))), None);
    assert_eq!(words(&episode).as_deref(), Some("Breaking Bad"));
}

#[test]
fn a_free_text_query_is_typed_as_a_plain_search() {
    let vars = echoed(&Query::Text {
        query: "some release".into(),
    });
    assert_eq!(vars.get("type").map(String::as_str), Some("search"));
    assert_eq!(vars.get("tmdb").map(String::as_str), Some(""));
}

#[test]
fn every_query_type_is_a_torznab_function_name() {
    const TORZNAB_FUNCTIONS: [&str; 5] = ["search", "tvsearch", "movie", "music", "book"];
    let queries = [
        Query::Text { query: "q".into() },
        Query::Movie {
            tmdb_id: None,
            imdb_id: None,
            title: "M".into(),
            year: None,
        },
        Query::Season {
            tmdb_id: None,
            title: "S".into(),
            season: 1,
        },
        Query::Episode {
            tmdb_id: None,
            title: "E".into(),
            season: 1,
            episode: 2,
        },
    ];
    for query in &queries {
        let t = echoed(query).get("type").cloned().unwrap_or_default();
        assert!(
            TORZNAB_FUNCTIONS.contains(&t.as_str()),
            "t={t:?} is not a torznab function"
        );
    }
}
