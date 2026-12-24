//! Files one parsed video into what a library's walk has found.

use crate::domain::naming::Parsed;
use crate::model::{Kind, MediaFile, MediaItem, Show};

use super::found::LibraryWalk;
use super::ids::{episode_logical_id, movie_logical_id, show_key};

pub(super) struct Indexed {
    pub item: String,
    pub show: Option<String>,
}

impl LibraryWalk<'_> {
    /// Adds a video to the film or the episode its name parsed to, which the
    /// first of its files creates, along with the episode's show.
    pub(super) fn index(
        &mut self,
        parsed: Parsed,
        added_at: &str,
        (file, mtime): (MediaFile, Option<i64>),
    ) -> Indexed {
        let item = MediaItem {
            library: self.def.id.clone(),
            added_at: added_at.to_string(),
            ..self.item_of(parsed, added_at)
        };
        let indexed = Indexed {
            item: item.id.clone(),
            show: item.show_id.clone(),
        };
        self.movie_seen |= item.kind == Kind::Movie;
        self.episode_seen |= item.kind == Kind::Episode;
        self.item_ids.insert(item.id.clone());
        self.found.mtimes.insert(file.id.clone(), mtime);
        let kept = self.found.items.entry(item.id.clone()).or_insert(item);
        kept.files.push(file);
        indexed
    }

    fn item_of(&mut self, parsed: Parsed, added_at: &str) -> MediaItem {
        match parsed {
            Parsed::Movie { title, year } => film(&self.def.id, title, year),
            Parsed::Episode {
                show_title,
                show_year,
                season,
                episode,
                episode_end,
                episode_title,
            } => {
                let show_id = self.show_of(&show_title, show_year, added_at);
                let unnamed = || format!("S{season:02}E{episode:02}");
                MediaItem {
                    id: episode_logical_id(&show_id, season, episode),
                    title: episode_title.clone().unwrap_or_else(unnamed),
                    kind: Kind::Episode,
                    year: show_year,
                    show_id: Some(show_id),
                    show_title: Some(show_title),
                    season: Some(season),
                    episode: Some(episode),
                    episode_end,
                    episode_title,
                    ..MediaItem::default()
                }
            }
        }
    }

    fn show_of(&mut self, title: &str, year: Option<u32>, added_at: &str) -> String {
        let id = show_key(&self.def.id, title);
        let show = self.found.shows.entry(id.clone()).or_insert_with(|| Show {
            id: id.clone(),
            title: title.to_string(),
            library: self.def.id.clone(),
            added_at: added_at.to_string(),
            ..Show::default()
        });
        show.year = show.year.or(year);
        id
    }
}

fn film(library: &str, title: String, year: Option<u32>) -> MediaItem {
    let title = if title.is_empty() {
        "Untitled".into()
    } else {
        title
    };
    MediaItem {
        id: movie_logical_id(library, &title, year),
        title,
        kind: Kind::Movie,
        year,
        ..MediaItem::default()
    }
}
