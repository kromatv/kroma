use crate::indexer::{Caps, EngineQuery};

type Params = Vec<(&'static str, String)>;

/// The parameter sets to try for a query, the strongest first.
pub(crate) fn attempts(query: &EngineQuery, caps: &Caps) -> Vec<Params> {
    match query {
        EngineQuery::Movie {
            tmdb_id,
            imdb_id,
            title,
            year,
        } => {
            let mut found = movie_by_id(caps, *tmdb_id, imdb_id.as_deref());
            found.push(in_words(film_words(title, *year)));
            found
        }
        EngineQuery::Episode {
            tmdb_id,
            title,
            season,
            episode,
        } => show_attempts(caps, *tmdb_id, Show::episode(title, *season, *episode)),
        EngineQuery::Season {
            tmdb_id,
            title,
            season,
        } => show_attempts(caps, *tmdb_id, Show::season(title, *season)),
    }
}

fn in_words(words: String) -> Params {
    vec![("t", "search".into()), ("q", words)]
}

fn film_words(title: &str, year: Option<u32>) -> String {
    match year {
        Some(year) => format!("{title} {year}"),
        None => title.to_string(),
    }
}

fn movie_by_id(caps: &Caps, tmdb_id: Option<u64>, imdb_id: Option<&str>) -> Vec<Params> {
    let tmdb = tmdb_id
        .filter(|_| caps.search_tmdb)
        .map(|id| ("tmdbid", id.to_string()));
    let imdb = imdb_id
        .filter(|_| caps.search_imdb)
        .map(|id| ("imdbid", id.trim_start_matches("tt").to_string()));
    [tmdb, imdb]
        .into_iter()
        .flatten()
        .map(|id| vec![("t", "movie".into()), id])
        .collect()
}

struct Show<'a> {
    title: &'a str,
    place: Params,
    words: String,
}

impl<'a> Show<'a> {
    fn episode(title: &'a str, season: u32, episode: u32) -> Self {
        Self {
            title,
            place: vec![("season", season.to_string()), ("ep", episode.to_string())],
            words: format!("{title} S{season:02}E{episode:02}"),
        }
    }

    fn season(title: &'a str, season: u32) -> Self {
        Self {
            title,
            place: vec![("season", season.to_string())],
            words: format!("{title} S{season:02}"),
        }
    }
}

fn show_attempts(caps: &Caps, tmdb_id: Option<u64>, show: Show) -> Vec<Params> {
    let by_id = tmdb_id
        .filter(|_| caps.tv_search_tmdb)
        .map(|id| ("tmdbid", id.to_string()));
    let by_title = caps.tv_search_season.then(|| ("q", show.title.to_string()));
    [by_id, by_title]
        .into_iter()
        .flatten()
        .map(|show_named| {
            [
                vec![("t", "tvsearch".into()), show_named],
                show.place.clone(),
            ]
            .concat()
        })
        .chain([in_words(show.words)])
        .collect()
}

#[cfg(test)]
mod tests;
