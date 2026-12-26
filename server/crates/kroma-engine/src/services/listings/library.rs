use anyhow::Result;

use crate::db::{self, Pool};
use crate::model::LibraryTitle;

pub(super) fn titles(pool: &Pool) -> Result<Vec<LibraryTitle>> {
    Ok(db::library_titles(&*pool.get()?)?)
}

#[cfg(test)]
mod tests;
