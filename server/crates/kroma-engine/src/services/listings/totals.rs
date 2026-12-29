//! What the catalogue adds up to, held between writes to the tables it is
//! counted from.

use std::sync::Arc;

use anyhow::Result;

use crate::db::pipeline::{raw_items, raw_shows, RawItem, RawShow};
use crate::db::{self, Pool};
use crate::model::Library;
use crate::services::watched::Watched;

/// The counts and the sums of the whole catalogue that the libraries and the
/// pages of the admin show.
pub struct Totals {
    counts: Watched<(usize, usize, usize)>,
    libraries: Watched<Vec<Library>>,
    media_bytes: Watched<i64>,
    described: Watched<(i64, i64, i64)>,
    lean: Watched<Lean>,
}

/// Every film, episode and show, with the little of each that a list of all of
/// them draws.
pub struct Lean {
    pub items: Vec<RawItem>,
    pub shows: Vec<RawShow>,
}

impl Totals {
    pub(super) fn new(pool: &Pool) -> Self {
        Self {
            counts: Watched::new(pool, db::COUNTED_FROM),
            libraries: Watched::new(pool, db::LIBRARIES_FROM),
            media_bytes: Watched::new(pool, db::MEDIA_BYTES_FROM),
            described: Watched::new(pool, db::DESCRIBED_FROM),
            lean: Watched::new(pool, db::pipeline::LEAN_FROM),
        }
    }

    /// [`db::counts`], answered from memory while none of the tables it reads
    /// was written.
    pub fn counts(&self, pool: &Pool) -> Result<(usize, usize, usize)> {
        self.counts.get(pool, db::counts).map(|counts| *counts)
    }

    /// [`db::list_libraries`], answered from memory while none of the tables it
    /// reads was written.
    pub fn libraries(&self, pool: &Pool) -> Result<Arc<Vec<Library>>> {
        self.libraries.get(pool, db::list_libraries)
    }

    /// [`db::total_media_bytes`], answered from memory while no file was
    /// written.
    pub fn media_bytes(&self, pool: &Pool) -> Result<i64> {
        let bytes = self.media_bytes.get(pool, db::total_media_bytes)?;
        Ok(*bytes)
    }

    /// [`db::metadata_counts`], answered from memory while none of the tables it
    /// reads was written.
    pub fn described(&self, pool: &Pool) -> Result<(i64, i64, i64)> {
        self.described
            .get(pool, db::metadata_counts)
            .map(|counts| *counts)
    }

    /// Every title, [`Lean`], answered from memory while none was written.
    pub fn lean(&self, pool: &Pool) -> Result<Arc<Lean>> {
        self.lean.get(pool, |pool| {
            Ok(Lean {
                items: raw_items(pool)?,
                shows: raw_shows(pool)?,
            })
        })
    }
}

#[cfg(test)]
mod tests;
