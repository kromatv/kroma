use std::collections::HashMap;

use kroma_domain::LibraryLanguages;
use serde::Deserialize;

use crate::{metadata_core, Connection, Result, Statements};

const SAVED_LIBRARIES: &str = "SELECT value FROM settings WHERE key = 'libraries'";

const OF_SHOWS: &str = "SELECT id, library FROM shows WHERE id IN";
const OF_ITEMS: &str = "SELECT i.id, COALESCE(s.library, i.library) \
     FROM items i LEFT JOIN shows s ON s.id = i.show_id WHERE i.id IN";

#[derive(Deserialize)]
struct Saved {
    id: String,
    #[serde(flatten)]
    languages: LibraryLanguages,
}

pub(super) struct Chosen(HashMap<String, LibraryLanguages>);

impl Chosen {
    pub(super) fn load(conn: &Connection) -> Result<Self> {
        let list: Option<String> = conn.optional_value(SAVED_LIBRARIES, [])?;
        let saved = list.and_then(|list| serde_json::from_str::<Option<Vec<Saved>>>(&list).ok());
        Ok(Self(
            saved
                .flatten()
                .unwrap_or_default()
                .into_iter()
                .filter(|library| library.languages.language.is_some())
                .map(|library| (library.id, library.languages))
                .collect(),
        ))
    }

    pub(super) fn is_empty(&self) -> bool {
        self.0.is_empty()
    }

    pub(super) fn of<'a>(&'a self, library: Option<&String>, reader: &'a str) -> Vec<&'a str> {
        library
            .and_then(|library| self.0.get(library))
            .map_or_else(|| vec![reader], LibraryLanguages::in_order)
    }
}

pub(super) fn libraries(
    conn: &Connection,
    kind: &str,
    ids: &[&str],
) -> Result<HashMap<String, String>> {
    let of = match kind {
        metadata_core::SHOW => OF_SHOWS,
        _ => OF_ITEMS,
    };
    let found = conn.query_in(
        ids,
        |placeholders| format!("{of} ({placeholders})"),
        |row| Ok((row.get(0)?, row.get(1)?)),
    )?;
    Ok(found)
}

#[cfg(test)]
mod tests;
