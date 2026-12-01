//! Native Cardigann indexer engine: runs Cardigann YAML tracker definitions
//! directly, as an alternative to Torznab/Jackett/Prowlarr. Definitions are
//! GPL and fetched at runtime by [`store`], not vendored into this repo.

#![allow(clippy::result_large_err)]

#[cfg(target_family = "wasm")]
extern crate kroma_sqlite_guest as rusqlite;

use kroma::prelude::*;

pub mod admin;
pub mod category;
pub mod context;
pub mod contract;
pub mod db;
pub mod definition;
pub mod dtos;
pub mod engine;
pub mod filters;
pub mod peers;
pub mod port;
pub mod routes;
pub mod search;
pub mod selector;
pub mod session;
pub mod store;
pub mod template;
pub mod xmltree;
#[cfg(feature = "xpath")]
pub mod xpath;

pub use dtos::*;

pub use contract::{Caps, DownloadTarget, Query, Release, SearchOutcome};
pub use session::Session;

pub use definition::Definition;

/// The protocol of a release a magnet or a `.torrent` downloads, and of any
/// release that names none.
pub const TORRENT: &str = "torrent";

/// The Indexers module: the native-engine admin routes, the points it answers,
/// and the daily job that keeps the definition catalog current.
pub struct IndexersModule;

impl Module for IndexersModule {
    fn routes(&self) -> Routes {
        routes::routes()
    }

    fn points(&self) -> Router {
        port::routes()
    }

    fn jobs(&self) -> Jobs {
        Jobs::new()
            .category("acquisition")
            .cron(admin::SYNC_JOB, "17 4 * * *", sync_definitions)
    }

    fn migrations(&self) -> &'static str {
        db::MIGRATIONS
    }

    fn steps(&self) -> &'static [kroma::db::Step] {
        db::STEPS
    }
}

async fn sync_definitions(ctx: Ctx) -> kroma::Result {
    kroma::blocking(move || Ok(admin::definition_store(&*ctx).sync().map(|_| ())?)).await
}

/// A configured built-in indexer: the chosen base link plus admin-entered
/// settings (`.Config.<name>` resolves against this, falling back to definition defaults).
#[derive(Debug, Clone, Default)]
pub struct IndexerConfig {
    pub base_url: String,
    pub settings: std::collections::HashMap<String, String>,
}

impl Query {
    /// The title alone, with no season/episode tag. What `{{ .Keywords }}` must
    /// expand to for a definition that sends the numbers as their own inputs.
    pub fn title(&self) -> String {
        match self {
            Query::Movie { title, year, .. } => match year {
                Some(y) => format!("{title} {y}"),
                None => title.clone(),
            },
            Query::Episode { title, .. } | Query::Season { title, .. } => title.clone(),
            Query::Text { query } => query.clone(),
        }
    }

    /// The categories among `categories` that can hold what this query looks
    /// for, or `None` when none can, so a film search never asks a TV-only
    /// tracker. A film keeps the anime category, where anime trackers file their
    /// films, and every query keeps a tracker's own categories (100000 and up),
    /// whose content nothing here knows. A free-text query keeps them all, and an
    /// empty set stays empty.
    pub fn narrow(&self, categories: &[u32]) -> Option<Vec<u32>> {
        let holds: fn(u32) -> bool = match self {
            Query::Movie { .. } => category::holds_films,
            Query::Episode { .. } | Query::Season { .. } => category::holds_episodes,
            Query::Text { .. } => return Some(categories.to_vec()),
        };
        if categories.is_empty() {
            return Some(Vec::new());
        }
        let kept: Vec<u32> = categories.iter().copied().filter(|&id| holds(id)).collect();
        (!kept.is_empty()).then_some(kept)
    }

    /// The free-text keywords a definition's `{{ .Keywords }}` expands to.
    pub fn keywords(&self) -> String {
        match self {
            Query::Movie { title, year, .. } => match year {
                Some(y) => format!("{title} {y}"),
                None => title.clone(),
            },
            Query::Episode {
                title,
                season,
                episode,
                ..
            } => {
                format!("{title} S{season:02}E{episode:02}")
            }
            Query::Season { title, season, .. } => format!("{title} S{season:02}"),
            Query::Text { query } => query.clone(),
        }
    }
}

impl Release {
    /// The release as a consumer reads it: one that names no protocol is a
    /// torrent, the only kind before releases named theirs, and a torrent always
    /// reports its seeders, 0 when the tracker does not say.
    pub fn settled(mut self) -> Self {
        if self.protocol.is_empty() {
            self.protocol = TORRENT.to_string();
        }
        if self.protocol == TORRENT {
            self.seeders.get_or_insert(0);
        }
        self
    }
}

impl Caps {
    pub fn from_definition(def: &Definition) -> Self {
        let has = |mode: &str, param: &str| {
            def.caps
                .modes
                .get(mode)
                .is_some_and(|params| params.iter().any(|p| p == param))
        };
        Caps {
            search_imdb: has("movie-search", "imdbid") || has("search", "imdbid"),
            search_tmdb: has("movie-search", "tmdbid") || has("search", "tmdbid"),
            tv_search_tmdb: has("tv-search", "tmdbid"),
            tv_search_season: has("tv-search", "season"),
            server_title: Some(def.name.clone()),
        }
    }
}

#[cfg(test)]
mod tests;
