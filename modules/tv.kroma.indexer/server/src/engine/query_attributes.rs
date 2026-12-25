use std::collections::HashMap;

use crate::definition::Definition;
use crate::Query;

// Whether the definition passes the season/episode as their OWN inputs. When it
// does, the keywords must be the bare title: `q=Black Mirror S02E01&season=2&ep=1`
// asks the tracker for a title literally containing "S02E01" and matches nothing.
// A definition without those inputs has only `q` to say it with, so the tag stays.
pub(super) fn sends_episode_inputs(def: &Definition) -> bool {
    def.search
        .inputs
        .iter()
        .chain(def.search.paths.iter().flat_map(|p| p.inputs.iter()))
        .any(|(key, _)| matches!(key.as_str(), "season" | "ep" | "episode"))
}

pub(super) fn query_attributes(query: &Query) -> HashMap<String, String> {
    let mut attributes = match query {
        Query::Movie { imdb_id, year, .. } => film_attributes(imdb_id.as_deref(), *year),
        Query::Episode {
            season, episode, ..
        } => vec![
            ("Season", season.to_string()),
            ("Ep", episode.to_string()),
            ("Episode", episode.to_string()),
        ],
        Query::Season { season, .. } => vec![("Season", season.to_string())],
        Query::Text { .. } => Vec::new(),
    };
    // A definition writes the words beside the id, one or the other being empty.
    if attributes.iter().all(|(name, _)| *name != "IMDBID") {
        attributes.push(("Q", query.title()));
    }
    attributes.push(("Type", torznab_function(query).to_string()));
    attributes.extend(tmdb_id(query).map(|id| ("TMDBID", id.to_string())));
    attributes
        .into_iter()
        .filter(|(_, value)| !value.is_empty())
        .map(|(name, value)| (name.to_string(), value))
        .collect()
}

// `Type` is the torznab FUNCTION NAME, not a human word for the query: every
// definition that reads it feeds it straight to a `t=` parameter
// (`t: "{{ .Query.Type }}"`), so the vocabulary is torznab's own - `search`,
// `tvsearch`, `movie`, `music`, `book`.
fn torznab_function(query: &Query) -> &'static str {
    match query {
        Query::Movie { .. } => "movie",
        Query::Episode { .. } | Query::Season { .. } => "tvsearch",
        Query::Text { .. } => "search",
    }
}

fn tmdb_id(query: &Query) -> Option<u64> {
    match query {
        Query::Movie { tmdb_id, .. }
        | Query::Episode { tmdb_id, .. }
        | Query::Season { tmdb_id, .. } => *tmdb_id,
        Query::Text { .. } => None,
    }
}

fn film_attributes(imdb_id: Option<&str>, year: Option<u32>) -> Vec<(&'static str, String)> {
    let mut attributes = Vec::new();
    if let Some(imdb_id) = imdb_id {
        let bare = imdb_id.trim_start_matches("tt");
        attributes.push(("IMDBID", format!("tt{bare}")));
        attributes.push(("IMDBIDShort", bare.to_string()));
    }
    attributes.extend(year.map(|year| ("Year", year.to_string())));
    attributes
}

#[cfg(test)]
mod keyword_tests;
#[cfg(test)]
mod tests;
