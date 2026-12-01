//! The show listing and the languages each show is heard and read in, held
//! between writes to the tables they are read from.

use std::collections::HashMap;
use std::sync::Arc;

use anyhow::Result;

use crate::db::{self, Pool};
use crate::model::{Show, ShowLanguages};
use crate::services::watched::Watched;

/// What `GET /api/shows` reads that is the same for every viewer.
pub struct ShowList {
    shows: Watched<Vec<Show>>,
    languages: Watched<HashMap<String, ShowLanguages>>,
}

impl ShowList {
    pub fn new(pool: &Pool) -> Self {
        Self {
            shows: Watched::new(pool, db::LISTED_SHOWS_FROM),
            languages: Watched::new(pool, db::SHOW_LANGUAGES_FROM),
        }
    }

    /// [`db::list_shows`], answered from memory while none of the tables it
    /// reads was written.
    pub fn shows(&self, pool: &Pool, library: Option<&str>) -> Result<Vec<Show>> {
        let listed = self.shows.get(pool, |pool| db::list_shows(pool, None))?;
        Ok(listed
            .iter()
            .filter(|show| library.is_none_or(|wanted| show.library == wanted))
            .cloned()
            .collect())
    }

    /// [`db::show_languages`], answered from memory while none of the tables it
    /// reads was written.
    pub fn languages(&self, pool: &Pool) -> Result<Arc<HashMap<String, ShowLanguages>>> {
        self.languages.get(pool, db::show_languages)
    }
}

#[cfg(test)]
mod tests;
