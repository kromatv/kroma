//! A few titles picked out of the listings by id.

use std::collections::HashMap;

use anyhow::Result;

use super::{cards, Listings};
use crate::db::{self, Pool};
use crate::model::{MediaCard, Show};

impl Listings {
    /// The cards of the films `ids` names, in that order: out of the listing
    /// while it is held, without a read of the database, and by id otherwise.
    /// What is not a film of the library is left out.
    pub fn picked_cards(
        &self,
        pool: &Pool,
        locale: &'static str,
        ids: &[String],
    ) -> Result<Vec<MediaCard>> {
        if let Some(listed) = self.movie_cards.current(&locale) {
            return Ok(picked(&listed, ids, |card| &card.id));
        }
        let read = cards::cards_by_id(pool, locale, ids)?;
        Ok(picked(&read, ids, |card| &card.id))
    }

    /// The series `ids` names, in that order, found as [`Self::picked_cards`]
    /// finds films.
    pub fn picked_shows(
        &self,
        pool: &Pool,
        locale: &'static str,
        ids: &[String],
    ) -> Result<Vec<Show>> {
        if let Some(listed) = self.shows.current(&locale) {
            return Ok(picked(&listed, ids, |show| &show.id));
        }
        let mut read = db::get_shows_by_ids(pool, ids)?;
        db::localize::overlay_shows(pool, &mut read, locale)?;
        Ok(picked(&read, ids, |show| &show.id))
    }
}

fn picked<T: Clone>(listed: &[T], ids: &[String], id_of: impl Fn(&T) -> &String) -> Vec<T> {
    let places: HashMap<&String, usize> = ids.iter().zip(0..).collect();
    let mut found: Vec<(usize, &T)> = listed
        .iter()
        .filter_map(|one| Some((*places.get(id_of(one))?, one)))
        .collect();
    found.sort_by_key(|(place, _)| *place);
    found.into_iter().map(|(_, one)| one.clone()).collect()
}

#[cfg(test)]
mod tests;
