//! What a request not settled or a download not over still asks for.

use std::collections::HashMap;

use kroma::prelude::*;
use kroma_module_sdk::domain::EpisodeRef;

use crate::matches::Match;

const OPEN_REQUESTS: &str = "SELECT kind, tmdb_id, seasons, episodes FROM requests \
                             WHERE status NOT IN ('available', 'denied', 'failed')";
const DOWNLOADS_UNDER_WAY: &str = "SELECT kind, tmdb_id, season, episodes FROM downloads \
                                   WHERE tmdb_id IS NOT NULL \
                                     AND status NOT IN ('imported', 'removed', 'failed')";

#[derive(Deserialize)]
struct Requested {
    kind: String,
    tmdb_id: i64,
    seasons: Option<String>,
    episodes: Option<String>,
}

#[derive(Deserialize)]
struct Downloading {
    kind: String,
    tmdb_id: i64,
    season: Option<u32>,
    episodes: Option<String>,
}

/// Which part of a title is asked for, a film being always asked for whole.
#[derive(Debug, PartialEq, Eq)]
enum Part {
    Whole,
    Season(u32),
    Episode(EpisodeRef),
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
struct Titled {
    film: bool,
    tmdb: i64,
}

impl Titled {
    fn named(kind: &str, tmdb: i64) -> Self {
        Self {
            film: kind == "movie",
            tmdb,
        }
    }
}

/// What is asked for, by title.
#[derive(Default)]
pub struct Claims(HashMap<Titled, Vec<Part>>);

impl Claims {
    pub async fn read(ctx: &Ctx) -> Result<Self> {
        let requests: Vec<Requested> = ctx.db().all(OPEN_REQUESTS, ()).await?;
        let downloads: Vec<Downloading> = ctx.db().all(DOWNLOADS_UNDER_WAY, ()).await?;
        let mut claims = Self::default();
        for asked in requests {
            claims.add(Titled::named(&asked.kind, asked.tmdb_id), asked.parts());
        }
        for coming in downloads {
            claims.add(Titled::named(&coming.kind, coming.tmdb_id), coming.parts());
        }
        Ok(claims)
    }

    fn add(&mut self, title: Titled, parts: Vec<Part>) {
        self.0.entry(title).or_default().extend(parts);
    }

    pub fn hold(&self, found: &Match) -> bool {
        let title = found.tmdb.map(|tmdb| Titled {
            film: found.show.is_none(),
            tmdb,
        });
        let parts = title.and_then(|title| self.0.get(&title));
        parts.is_some_and(|parts| parts.iter().any(|part| part.covers(found)))
    }
}

impl Part {
    fn covers(&self, found: &Match) -> bool {
        match self {
            Part::Whole => true,
            Part::Season(season) => found.season == Some(*season),
            Part::Episode(one) => found.season == Some(one.season) && found.holds(one.episode),
        }
    }
}

fn listed<T: serde::de::DeserializeOwned>(json: &Option<String>) -> Option<Vec<T>> {
    serde_json::from_str(json.as_deref()?).ok()
}

impl Requested {
    fn parts(&self) -> Vec<Part> {
        let seasons = listed(&self.seasons).unwrap_or_default();
        let episodes = listed(&self.episodes).unwrap_or_default();
        let parts: Vec<Part> = seasons
            .into_iter()
            .map(Part::Season)
            .chain(episodes.into_iter().map(Part::Episode))
            .collect();
        match parts.is_empty() {
            true => vec![Part::Whole],
            false => parts,
        }
    }
}

impl Downloading {
    fn parts(&self) -> Vec<Part> {
        let Some(season) = self.season else {
            return vec![Part::Whole];
        };
        match listed::<u32>(&self.episodes) {
            Some(episodes) if !episodes.is_empty() => episodes
                .into_iter()
                .map(|episode| Part::Episode(EpisodeRef { season, episode }))
                .collect(),
            _ => vec![Part::Season(season)],
        }
    }
}
