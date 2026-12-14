//! The pictures a probe found inside each file and kept as its title's art: a
//! Matroska attachment, an MP4 cover. They come behind the ones beside the
//! title's files and the ones an admin chose, and before fetched art. Each one
//! is read back as kept art through [`crate::art_beside`].

use crate::text_pairs::text_pairs;
use crate::{params, Pool, Result};

const INSERT: &str =
    "INSERT INTO art_embedded (file_id, role, stream, url) VALUES (?1, ?2, ?3, ?4)";

const UNREAD: &str = "SELECT f.id, f.abs_path FROM files f WHERE f.probed = 1 \
     AND NOT EXISTS (SELECT 1 FROM pictures_read r WHERE r.file_id = f.id)";

const OF_AN_EPISODE: &str =
    "SELECT EXISTS (SELECT 1 FROM files f JOIN items i ON i.id = f.item_id \
     WHERE f.id = ?1 AND i.kind = 'episode')";

/// One picture found inside a file: its role for the file's title, its stream
/// in the file, and the URL it is served under.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct Picture {
    pub role: &'static str,
    pub stream: u32,
    pub url: String,
}

/// Keep `pictures` as the ones found inside `file_id`, in place of what an
/// earlier probe found, and note the file as read.
pub fn replace(pool: &Pool, file_id: &str, pictures: &[Picture]) -> Result<()> {
    let mut conn = pool.get()?;
    let tx = conn.transaction()?;
    tx.execute("DELETE FROM art_embedded WHERE file_id = ?1", [file_id])?;
    for picture in pictures {
        let row = params![file_id, picture.role, picture.stream, picture.url];
        tx.execute(INSERT, row)?;
    }
    tx.execute(
        "INSERT OR IGNORE INTO pictures_read (file_id) VALUES (?1)",
        [file_id],
    )?;
    tx.commit()?;
    Ok(())
}

/// Every probed file whose pictures were never read, as `(file_id, abs_path)`:
/// the files probed before pictures were read.
pub fn unread_files(pool: &Pool) -> Result<Vec<(String, String)>> {
    text_pairs(pool, UNREAD)
}

/// Whether `file_id` is a file of an episode.
pub fn of_an_episode(pool: &Pool, file_id: &str) -> Result<bool> {
    Ok(pool
        .get()?
        .query_row(OF_AN_EPISODE, [file_id], |r| r.get(0))?)
}

#[cfg(test)]
mod tests;
