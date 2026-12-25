use super::super::build_requests;
use super::sends_episode_inputs;
use crate::definition::Definition;
use crate::{IndexerConfig, Query};

fn def_with_inputs(inputs: &str) -> Definition {
    crate::definition::parse(
        format!(
            r#"
id: t
name: T
caps:
  categorymappings:
    - {{id: 5000, cat: TV}}
  modes:
    tv-search: [q, season, ep]
search:
  paths:
    - path: /api
  inputs:
{inputs}
  rows:
    selector: item
  fields:
    title:
      selector: title
"#
        )
        .as_bytes(),
    )
    .expect("definition fixture must parse")
}

fn tracker() -> IndexerConfig {
    IndexerConfig {
        base_url: "https://tracker.example/".into(),
        ..IndexerConfig::default()
    }
}

fn episode() -> Query {
    Query::Episode {
        tmdb_id: None,
        title: "Black Mirror".into(),
        season: 2,
        episode: 1,
    }
}

#[test]
fn a_definition_with_season_and_ep_inputs_searches_the_bare_title() {
    let def = def_with_inputs(
        "    q: \"{{ .Keywords }}\"\n    season: \"{{ .Query.Season }}\"\n    ep: \"{{ .Query.Ep }}\"",
    );
    assert!(sends_episode_inputs(&def));
    let reqs = build_requests(&def, &tracker(), &episode(), &[5000]);
    let q = reqs
        .first()
        .and_then(|r| r.inputs.iter().find(|(k, _)| k == "q"))
        .map(|(_, v)| v.clone());
    assert_eq!(q.as_deref(), Some("Black Mirror"));
}

#[test]
fn any_name_for_the_season_or_the_episode_is_an_input_of_its_own() {
    for name in ["season", "ep", "episode"] {
        assert!(sends_episode_inputs(&def_with_inputs(&format!(
            "    {name}: \"1\""
        ))));
    }
    assert!(!sends_episode_inputs(&def_with_inputs("    page: \"1\"")));
}

#[test]
fn a_definition_with_only_q_keeps_the_episode_tag_in_it() {
    let def = def_with_inputs("    q: \"{{ .Keywords }}\"");
    assert!(!sends_episode_inputs(&def));
    let reqs = build_requests(&def, &tracker(), &episode(), &[5000]);
    let q = reqs
        .first()
        .and_then(|r| r.inputs.iter().find(|(k, _)| k == "q"))
        .map(|(_, v)| v.clone());
    assert_eq!(q.as_deref(), Some("Black Mirror S02E01"));
}
