//! The songs heard in each file, and the numbers their soundtracks are found by.

use std::collections::HashMap;

use kroma_domain::SongHeard;

use crate::text_pairs::text_pairs;
use crate::{Pool, Result, params};

/// Keeps `songs` as the ones heard in `file_id`, in place of those kept before.
/// An empty list is kept too: it says the file was listened to.
pub fn set_file_songs(pool: &Pool, file_id: &str, songs: &[SongHeard]) -> Result<()> {
    let json = serde_json::to_string(songs)?;
    pool.write(
        "INSERT OR REPLACE INTO file_songs (file_id, songs) VALUES (?1, ?2)",
        params![file_id, json],
    )
}

/// The songs heard in `file_id`, or `None` when it was not listened to. A row
/// that no longer parses reads as `None` too.
pub fn file_songs(pool: &Pool, file_id: &str) -> Result<Option<Vec<SongHeard>>> {
    let json: Option<String> = pool.optional_value(
        "SELECT songs FROM file_songs WHERE file_id = ?1",
        params![file_id],
    )?;
    Ok(json.and_then(|json| serde_json::from_str(&json).ok()))
}

const NUMBERED: &str = "SELECT i.id, c.imdb_id FROM items i \
    JOIN metadata_core c ON c.subject_id = COALESCE(i.show_id, i.id) \
      AND c.subject_kind = CASE WHEN i.show_id IS NULL THEN 'item' ELSE 'show' END \
    WHERE c.imdb_id IS NOT NULL";

/// The IMDb number of every film, and of the series of every episode, by item id:
/// what a soundtrack is found by.
pub fn imdb_numbers(pool: &Pool) -> Result<HashMap<String, String>> {
    text_pairs(pool, NUMBERED)
}

/// The IMDb number of the film `item_id`, or of its series for an episode.
pub fn imdb_number(pool: &Pool, item_id: &str) -> Result<Option<String>> {
    let sql = format!("{NUMBERED} AND i.id = ?1");
    pool.query_optional(&sql, params![item_id], |row| row.get(1))
}

#[cfg(test)]
mod tests;
