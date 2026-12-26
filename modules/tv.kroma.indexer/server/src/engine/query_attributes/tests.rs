use super::super::build_requests;
use super::super::test_support::{build_def, cfg};
use super::*;

const ECHOING: &str = r#"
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
"#;

fn echoed(query: &Query) -> String {
    let requests = build_requests(&build_def(ECHOING), &cfg("https://site.to/"), query, &[]);
    let inputs = requests[0].inputs.iter();
    let said: Vec<_> = inputs
        .map(|(name, value)| format!("{name}={value}"))
        .collect();
    said.join(" ")
}

fn film(imdb_id: Option<&str>) -> Query {
    Query::Movie {
        tmdb_id: Some(603),
        imdb_id: imdb_id.map(str::to_string),
        title: "The Matrix".into(),
        year: Some(1999),
    }
}

fn episode(tmdb_id: Option<u64>) -> Query {
    Query::Episode {
        tmdb_id,
        title: "Breaking Bad".into(),
        season: 2,
        episode: 7,
    }
}

#[test]
fn an_episode_query_sets_both_spellings_of_the_episode_variable() {
    // Cardigann definitions in the wild use `.Query.Ep` and `.Query.Episode`
    // interchangeably; a definition that reads the one we did not set builds
    // a URL with an empty episode and searches the whole season.
    assert_eq!(
        echoed(&episode(Some(1396))),
        "type=tvsearch tmdb=1396 season=2 ep=7 episode=7"
    );
}

#[test]
fn a_season_query_sets_no_episode_at_all() {
    let season = Query::Season {
        tmdb_id: Some(1396),
        title: "Breaking Bad".into(),
        season: 2,
    };

    assert_eq!(echoed(&season), "type=tvsearch tmdb=1396 season=2");
}

#[test]
fn a_movie_query_carries_both_imdb_spellings_with_one_prefix_and_the_year() {
    let said = "type=movie tmdb=603 imdb=tt0133093 imdbshort=0133093 year=1999";

    assert_eq!(echoed(&film(Some("0133093"))), said);
    assert_eq!(echoed(&film(Some("tt0133093"))), said);
}

#[test]
fn the_words_are_given_when_no_id_says_what_is_looked_for() {
    let words = |query: &Query| query_attributes(query).remove("Q");

    assert_eq!(words(&film(None)).as_deref(), Some("The Matrix 1999"));
    assert_eq!(words(&film(Some("tt0133093"))), None);
    assert_eq!(words(&episode(None)).as_deref(), Some("Breaking Bad"));
}

#[test]
fn a_free_text_query_is_typed_as_a_plain_search() {
    let text = Query::Text {
        query: "some release".into(),
    };

    assert_eq!(echoed(&text), "type=search");
}
