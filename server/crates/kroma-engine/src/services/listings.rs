//! The movie and show listings, in each language they were asked in, the
//! languages each title is heard and read in, and the titles the monitoring page
//! lists, held between writes to the tables they are read from.

use std::collections::{BTreeSet, HashMap};
use std::sync::Arc;

use anyhow::Result;

use crate::db::{self, Pool};
use crate::model::{LibraryTitle, MediaCard, Show, ShowLanguages, SplashEntry, SplashSample};
use crate::services::pages::Pages;
use crate::services::reco::Histories;
use crate::services::search::Favoured;
use crate::services::sent_json::SentJson;
use crate::services::watched::{Watched, WatchedBy};

mod ahead;
mod cards;
mod covers;
mod library;
mod picked;

pub use ahead::{keep_listings_ahead, warm_listings};
pub use cards::ListedFor;

/// What `GET /api/shows`, `GET /api/movies?view=card` and
/// `GET /api/monitoring/library` read that is the same for every viewer, and
/// what is read of each account beside it.
pub struct Listings {
    pub pages: Pages,
    pub favoured: Favoured,
    pub histories: Histories,
    shows: WatchedBy<&'static str, Vec<Show>>,
    show_languages: Watched<HashMap<String, ShowLanguages>>,
    movie_cards: WatchedBy<&'static str, Vec<MediaCard>>,
    movie_lists: WatchedBy<ListedFor, SentJson>,
    library_titles: Watched<Vec<LibraryTitle>>,
    counts: Watched<(usize, usize, usize)>,
}

impl Listings {
    pub fn new(pool: &Pool) -> Self {
        let localized = |tables: &[&'static str]| [tables, db::localize::LOCALIZED_FROM].concat();
        let movies = localized(&[db::MOVIE_CARDS_FROM, db::SUBTITLE_FILES_FROM].concat());
        Self {
            pages: Pages::new(pool),
            favoured: Favoured::new(pool),
            histories: Histories::new(pool),
            shows: WatchedBy::new(pool, &localized(db::LISTED_SHOWS_FROM)),
            show_languages: Watched::new(pool, db::SHOW_LANGUAGES_FROM),
            movie_cards: WatchedBy::new(pool, &movies),
            movie_lists: WatchedBy::new(pool, &movies),
            library_titles: Watched::new(pool, db::LIBRARY_TITLES_FROM),
            counts: Watched::new(pool, db::COUNTED_FROM),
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
        Ok(in_library(&listed, library))
    }

    /// [`db::show_languages`], answered from memory while none of the tables it
    /// reads was written.
    pub fn show_languages(&self, pool: &Pool) -> Result<Arc<HashMap<String, ShowLanguages>>> {
        self.show_languages.get(pool, db::show_languages)
    }

    /// Every film's card in `locale`, answered from memory while none of the
    /// tables it is read from was written.
    pub fn movie_cards(&self, pool: &Pool, locale: &'static str) -> Result<Arc<Vec<MediaCard>>> {
        self.movie_cards
            .get(pool, locale, |pool| cards::movie_cards_in(pool, locale))
    }

    /// Every film's card as the JSON sent to whoever `listed` names, answered
    /// from memory while none of the tables the cards are read from was
    /// written. A compressed form is made the first time a caller asks for it.
    pub fn movie_list(&self, pool: &Pool, listed: &ListedFor) -> Result<Arc<SentJson>> {
        self.movie_lists.get(pool, listed.clone(), |pool| {
            self.movie_list_in(pool, listed).map(SentJson::new)
        })
    }

    /// [`db::library_titles`], answered from memory while none of the tables it
    /// reads was written.
    pub fn library_titles(&self, pool: &Pool) -> Result<Arc<Vec<LibraryTitle>>> {
        self.library_titles.get(pool, library::titles)
    }

    /// [`db::counts`], answered from memory while none of the tables it reads
    /// was written.
    pub fn counts(&self, pool: &Pool) -> Result<(usize, usize, usize)> {
        self.counts.get(pool, db::counts).map(|counts| *counts)
    }

    /// The `sample` of the titles that have a backdrop: from the listings last
    /// read in `locale`, without a read of the database, when they hold that
    /// many, and by [`db::splash_entries`] otherwise.
    pub fn covers(
        &self,
        pool: &Pool,
        locale: &'static str,
        sample: SplashSample,
    ) -> Result<Vec<SplashEntry>> {
        match self.held_covers(locale, sample) {
            Some(covers) => Ok(covers),
            None => db::splash_entries(pool, sample, locale),
        }
    }

    /// Read every listing in each of `locales`, and the film list of each of
    /// `lists`, now, so the first caller after a start finds it held.
    pub fn read_in(
        &self,
        pool: &Pool,
        locales: &BTreeSet<&'static str>,
        lists: &BTreeSet<ListedFor>,
    ) -> Result<()> {
        let each = || locales.iter().copied();
        self.shows.read_each(pool, each(), shows_in)?;
        self.movie_cards
            .read_each(pool, each(), cards::movie_cards_in)?;
        self.movie_lists
            .read_each(pool, lists.iter().cloned(), |pool, listed| {
                self.encoded_movie_list(pool, &listed)
            })?;
        self.show_languages(pool).map(drop)
    }

    /// Read again now every listing asked for once that a write moved since,
    /// in each language it was asked in, so the next caller finds it held.
    pub fn read_ahead(&self, pool: &Pool) -> Result<()> {
        self.shows.read_ahead(pool, shows_in)?;
        self.show_languages.read_ahead(pool, db::show_languages)?;
        self.movie_cards.read_ahead(pool, cards::movie_cards_in)?;
        self.library_titles.read_ahead(pool, library::titles)?;
        self.movie_lists
            .read_ahead(pool, |pool, listed| self.encoded_movie_list(pool, &listed))
    }

    /// A count that moves with every write to a table a listing reads.
    pub fn generation(&self) -> u64 {
        [
            self.shows.generation(),
            self.show_languages.generation(),
            self.movie_cards.generation(),
            self.movie_lists.generation(),
            self.library_titles.generation(),
        ]
        .into_iter()
        .fold(0, u64::wrapping_add)
    }

    fn held_covers(
        &self,
        locale: &'static str,
        sample: SplashSample,
    ) -> Option<Vec<SplashEntry>> {
        let movies = self.movie_cards.last(&locale)?;
        let shows = self.shows.last(&locale)?;
        covers::drawn(&movies, &shows, sample)
    }

    fn movie_list_in(&self, pool: &Pool, listed: &ListedFor) -> Result<Vec<u8>> {
        let cards = self.movie_cards(pool, listed.locale)?;
        cards::listed_json(&cards, listed)
    }

    fn encoded_movie_list(&self, pool: &Pool, listed: &ListedFor) -> Result<SentJson> {
        let json = self.movie_list_in(pool, listed)?;
        Ok(SentJson::new(json).in_every_encoding())
    }
}

fn shows_in(pool: &Pool, locale: &'static str) -> Result<Vec<Show>> {
    let mut shows = db::list_shows(pool, None)?;
    db::localize::overlay_shows(pool, &mut shows, locale)?;
    Ok(shows)
}

fn in_library(listed: &[Show], library: Option<&str>) -> Vec<Show> {
    listed
        .iter()
        .filter(|show| library.is_none_or(|wanted| show.library == wanted))
        .cloned()
        .collect()
}

#[cfg(test)]
mod tests;
