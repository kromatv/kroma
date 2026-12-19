use std::collections::HashMap;

use anyhow::Result;
use bytes::Bytes;

use crate::db::{self, Pool};
use crate::model::{MediaCard, MediaItem};

/// Every film as a grid draws it in one language, with the languages its
/// subtitle files add, and the same list as the JSON a caller kept from
/// nothing is sent.
pub struct MovieCards {
    pub cards: Vec<MediaCard>,
    pub json: Bytes,
}

pub(super) fn movie_cards_in(pool: &Pool, locale: &'static str) -> Result<MovieCards> {
    let subtitle_files = db::subtitle_file_languages(pool)?;
    let cards: Vec<MediaCard> = db::list_movie_cards(pool, locale)?
        .into_iter()
        .map(|movie| card_of(movie, &subtitle_files))
        .collect();
    let json = Bytes::from(serde_json::to_vec(&cards)?);
    Ok(MovieCards { cards, json })
}

fn card_of(movie: MediaItem, subtitle_files: &HashMap<String, Vec<String>>) -> MediaCard {
    let mut card = MediaCard::from(movie);
    let outside = subtitle_files.get(&card.id).into_iter().flatten();
    outside.for_each(|code| card.languages.read(Some(code)));
    card
}
