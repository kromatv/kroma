use std::collections::HashMap;

use anyhow::Result;

use crate::db::{self, Pool};
use crate::domain::{Ceiling, MaturityLevel};
use crate::model::{MediaCard, MediaItem};
use crate::services::viewer::Viewer;

/// Who a whole film list is written for: the language its titles are in, and
/// the country whose ratings its badges show beside the server's.
#[derive(Debug, Clone, PartialEq, Eq, Hash, PartialOrd, Ord)]
pub struct ListedFor {
    pub locale: &'static str,
    pub reader: String,
    pub server: String,
}

impl ListedFor {
    /// The list `viewer` is sent in `locale`, when nothing is kept from it,
    /// so it reads every film and only its badges differ.
    pub fn of(viewer: &Viewer, locale: &'static str) -> Option<Self> {
        viewer.keeps_nothing().then(|| Self {
            locale,
            reader: viewer.ceiling.reader.clone(),
            server: viewer.ceiling.server.clone(),
        })
    }

    fn ceiling(&self) -> Ceiling {
        Ceiling {
            level: MaturityLevel::Adult,
            reader: self.reader.clone(),
            server: self.server.clone(),
        }
    }
}

pub(super) fn movie_cards_in(pool: &Pool, locale: &'static str) -> Result<Vec<MediaCard>> {
    let subtitle_files = db::subtitle_file_languages(pool)?;
    let cards = db::list_movie_cards(pool, locale)?
        .into_iter()
        .map(|movie| card_of(movie, &subtitle_files))
        .collect();
    Ok(cards)
}

/// The cards of the films `ids` names, in no order. Each names the languages of
/// its own files alone, without those of a subtitle kept beside them.
pub(super) fn cards_by_id(
    pool: &Pool,
    locale: &'static str,
    ids: &[String],
) -> Result<Vec<MediaCard>> {
    let mut movies = db::get_items_by_ids(pool, ids)?;
    db::localize::overlay_items(pool, &mut movies, locale)?;
    Ok(movies.into_iter().map(MediaCard::from).collect())
}

pub(super) fn listed_json(cards: &[MediaCard], listed: &ListedFor) -> Result<Vec<u8>> {
    if listed.reader == listed.server {
        return Ok(serde_json::to_vec(cards)?);
    }
    let ceiling = listed.ceiling();
    let badged: Vec<MediaCard> = cards.iter().map(|card| badged(card, &ceiling)).collect();
    Ok(serde_json::to_vec(&badged)?)
}

fn badged(card: &MediaCard, ceiling: &Ceiling) -> MediaCard {
    let mut card = card.clone();
    if let Some(meta) = card.metadata.as_mut() {
        ceiling.relabel(meta);
    }
    card
}

fn card_of(movie: MediaItem, subtitle_files: &HashMap<String, Vec<String>>) -> MediaCard {
    let mut card = MediaCard::from(movie);
    let outside = subtitle_files.get(&card.id).into_iter().flatten();
    outside.for_each(|code| card.languages.read(Some(code)));
    card
}
