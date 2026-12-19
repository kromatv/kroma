//! The movie and show listings, in each language they were asked in, and the
//! languages each title is heard and read in, held between writes to the
//! tables they are read from.

use std::collections::{BTreeSet, HashMap};
use std::sync::Arc;

use anyhow::Result;

use crate::db::{self, Pool};
use crate::model::{MediaItem, Show, ShowLanguages};
use crate::services::watched::{Watched, WatchedBy};

mod ahead;

pub use ahead::{keep_listings_ahead, warm_listings};

/// What `GET /api/shows` and `GET /api/movies?view=card` read that is the same
/// for every viewer.
pub struct Listings {
    shows: WatchedBy<&'static str, Vec<Show>>,
    show_languages: Watched<HashMap<String, ShowLanguages>>,
    movie_cards: WatchedBy<&'static str, Vec<MediaItem>>,
    subtitle_files: Watched<HashMap<String, Vec<String>>>,
}

impl Listings {
    pub fn new(pool: &Pool) -> Self {
        let localized = |tables: &[&'static str]| [tables, db::localize::LOCALIZED_FROM].concat();
        Self {
            shows: WatchedBy::new(pool, &localized(db::LISTED_SHOWS_FROM)),
            show_languages: Watched::new(pool, db::SHOW_LANGUAGES_FROM),
            movie_cards: WatchedBy::new(pool, &localized(db::MOVIE_CARDS_FROM)),
            subtitle_files: Watched::new(pool, db::SUBTITLE_FILES_FROM),
        }
    }

    /// [`db::list_shows`] in `locale`, answered from memory while none of the
    /// tables it reads was written.
    pub fn shows(
        &self,
        pool: &Pool,
        library: Option<&str>,
        locale: &'static str,
    ) -> Result<Vec<Show>> {
        let listed = self
            .shows
            .get(pool, locale, |pool| shows_in(pool, locale))?;
        Ok(in_library(&listed, library, |show| &show.library))
    }

    /// [`db::show_languages`], answered from memory while none of the tables it
    /// reads was written.
    pub fn show_languages(&self, pool: &Pool) -> Result<Arc<HashMap<String, ShowLanguages>>> {
        self.show_languages.get(pool, db::show_languages)
    }

    /// [`db::list_movie_cards`], answered from memory while none of the tables
    /// it reads was written.
    pub fn movie_cards(
        &self,
        pool: &Pool,
        library: Option<&str>,
        locale: &'static str,
    ) -> Result<Vec<MediaItem>> {
        let listed = self
            .movie_cards
            .get(pool, locale, |pool| db::list_movie_cards(pool, locale))?;
        Ok(in_library(&listed, library, |movie| &movie.library))
    }

    /// [`db::subtitle_file_languages`], answered from memory while none of the
    /// tables it reads was written.
    pub fn subtitle_files(&self, pool: &Pool) -> Result<Arc<HashMap<String, Vec<String>>>> {
        self.subtitle_files.get(pool, db::subtitle_file_languages)
    }

    /// Read every listing in each of `locales` now, so the first caller after
    /// a start finds it held.
    pub fn read_in(&self, pool: &Pool, locales: &BTreeSet<&'static str>) -> Result<()> {
        let each = || locales.iter().copied();
        self.shows.read_each(pool, each(), shows_in)?;
        self.movie_cards
            .read_each(pool, each(), db::list_movie_cards)?;
        self.show_languages(pool)?;
        self.subtitle_files(pool).map(drop)
    }

    /// Read again now every listing asked for once that a write moved since,
    /// in each language it was asked in, so the next caller finds it held.
    pub fn read_ahead(&self, pool: &Pool) -> Result<()> {
        self.shows.read_ahead(pool, shows_in)?;
        self.show_languages.read_ahead(pool, db::show_languages)?;
        self.movie_cards.read_ahead(pool, db::list_movie_cards)?;
        self.subtitle_files
            .read_ahead(pool, db::subtitle_file_languages)
    }

    /// A count that moves with every write to a table a listing reads.
    pub fn generation(&self) -> u64 {
        [
            self.shows.generation(),
            self.show_languages.generation(),
            self.movie_cards.generation(),
            self.subtitle_files.generation(),
        ]
        .into_iter()
        .fold(0, u64::wrapping_add)
    }
}

fn shows_in(pool: &Pool, locale: &'static str) -> Result<Vec<Show>> {
    let mut shows = db::list_shows(pool, None)?;
    db::localize::overlay_shows(pool, &mut shows, locale)?;
    Ok(shows)
}

fn in_library<T: Clone>(listed: &[T], library: Option<&str>, of: impl Fn(&T) -> &String) -> Vec<T> {
    listed
        .iter()
        .filter(|title| library.is_none_or(|wanted| of(title) == wanted))
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests;
