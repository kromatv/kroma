//! The films and episodes of the catalog, as this module names them.

use kroma::prelude::*;
use kroma_module_sdk::domain::{EpisodeRef, RequestKind, TitleRef};

/// A film, or an episode, whose `title` is then its show's.
#[kroma::dto]
#[derive(Debug, Clone)]
pub struct Title {
    pub item: String,
    pub kind: String,
    pub title: String,
    pub year: Option<u32>,
    pub library: String,
    pub show: Option<String>,
    pub season: Option<u32>,
    pub episode: Option<u32>,
    pub episode_end: Option<u32>,
    pub episode_title: Option<String>,
    pub tmdb: Option<u64>,
    pub poster: Option<String>,
}

impl Title {
    /// How TMDB knows the film, or the show of the episode.
    pub fn reference(&self) -> Option<TitleRef> {
        let kind = match self.show {
            Some(_) => RequestKind::Show,
            None => RequestKind::Movie,
        };
        self.tmdb.map(|tmdb_id| TitleRef { kind, tmdb_id })
    }

    /// Every episode its file holds, none for a film.
    pub fn episodes(&self) -> Vec<EpisodeRef> {
        let Some((season, first)) = self.season.zip(self.episode) else {
            return Vec::new();
        };
        (first..=self.episode_end.unwrap_or(first))
            .map(|episode| EpisodeRef { season, episode })
            .collect()
    }
}

/// The titles of `items`, by name, a show's episodes in order.
pub async fn named(ctx: &Ctx, items: &[String]) -> Result<Vec<Title>> {
    let sql = include_str!("titles.sql");
    let mut titles: Vec<Title> = ctx.db().all_among(sql, items).await?;
    titles.sort_by_cached_key(|one| {
        (
            one.title.to_lowercase(),
            one.season,
            one.episode,
            one.item.clone(),
        )
    });
    Ok(titles)
}

/// The name of a show, `None` when the catalog has none by that id.
pub async fn show_named(ctx: &Ctx, show: &str) -> Result<Option<String>> {
    ctx.db()
        .optional("SELECT title FROM shows WHERE id = ?1", (show.to_string(),))
        .await
}
