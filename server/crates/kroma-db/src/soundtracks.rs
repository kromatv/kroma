//! The public file of soundtracks: for each film and series, by its IMDb number, the
//! songs of its albums, each with what it is recognised by. It is the same for every
//! server and only read here.

use std::collections::HashMap;
use std::path::Path;

use rusqlite::{Connection, OpenFlags, Row};

use crate::Result;

const FORMAT: i64 = 1;

const SONGS: &str = "SELECT s.title, s.artist, s.length_ms, s.print \
    FROM film_songs f JOIN songs s ON s.id = f.song WHERE f.film = ?1 ORDER BY s.id";

const LISTS: &str = "SELECT film, group_concat(song, ',' ORDER BY song) FROM film_songs GROUP BY film";

/// The file, open. A reader opens it for one title and drops it.
pub struct Soundtracks(Connection);

/// A song of a soundtrack.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct SoundtrackSong {
    pub title: String,
    pub artist: Option<String>,
    pub length_ms: u64,
    /// One Chromaprint item in four of its first two minutes.
    pub items: Vec<u32>,
}

impl Soundtracks {
    /// Opens the file at `path`, or answers `None` when it is of a later format than
    /// this server reads.
    pub fn open(path: &Path) -> Result<Option<Self>> {
        let file = Connection::open_with_flags(path, OpenFlags::SQLITE_OPEN_READ_ONLY)?;
        let format: i64 = file.query_row("PRAGMA user_version", [], |row| row.get(0))?;
        Ok((format == FORMAT).then_some(Self(file)))
    }

    /// The songs of the film or series `imdb_id` (`tt0055031`).
    pub fn of(&self, imdb_id: &str) -> Result<Vec<SoundtrackSong>> {
        let Some(film) = film_number(imdb_id) else {
            return Ok(Vec::new());
        };
        let mut query = self.0.prepare(SONGS)?;
        let songs = query.query_map([film], song)?;
        Ok(songs.collect::<rusqlite::Result<_>>()?)
    }

    /// The songs each film or series has, as a text that changes when they do, by
    /// [`film_number`].
    pub fn lists(&self) -> Result<HashMap<u32, String>> {
        let mut query = self.0.prepare(LISTS)?;
        let lists = query.query_map([], |row| Ok((row.get(0)?, row.get(1)?)))?;
        Ok(lists.collect::<rusqlite::Result<_>>()?)
    }
}

/// What an IMDb number is in the file: `tt0055031` is 55031.
pub fn film_number(imdb_id: &str) -> Option<u32> {
    imdb_id.strip_prefix("tt")?.parse().ok()
}

fn song(row: &Row) -> rusqlite::Result<SoundtrackSong> {
    let print: Vec<u8> = row.get(3)?;
    Ok(SoundtrackSong {
        title: row.get(0)?,
        artist: row.get(1)?,
        length_ms: row.get::<_, u32>(2)?.into(),
        items: print.as_chunks().0.iter().copied().map(u32::from_le_bytes).collect(),
    })
}

/// An empty file at `path`, in the format [`Soundtracks::open`] reads.
#[cfg(any(test, feature = "testing"))]
pub fn empty_at(path: &Path) -> Connection {
    let file = Connection::open(path).expect("create soundtracks");
    file.execute_batch(include_str!("soundtracks/format.sql")).expect("write its tables");
    file
}

#[cfg(test)]
mod tests;
