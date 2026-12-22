//! The poster, the backdrop and the logo an admin chose for a title, and the
//! thumbnail of an episode. They come before the pictures kept beside its
//! files, which come before fetched art.

use std::collections::HashMap;

use crate::{params, Connection, Pool, Result};

/// One picture of a title: the `kind` title `id`, and the role the picture has
/// for it.
#[derive(Debug, Clone, Copy)]
pub struct Slot<'a> {
    pub kind: &'a str,
    pub id: &'a str,
    pub role: &'a str,
}

/// Show the picture served under `url` in `slot`, in place of any chosen before.
pub fn choose(pool: &Pool, slot: Slot<'_>, url: &str) -> Result<()> {
    pool.write(
        "INSERT OR REPLACE INTO art_chosen (subject_kind, subject_id, role, url, chosen_at) \
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            slot.kind,
            slot.id,
            slot.role,
            url,
            kroma_primitives::now_ms()
        ],
    )
}

/// Hand `slot` back to the picture beside the title's files, or to fetched art.
pub fn clear(pool: &Pool, slot: Slot<'_>) -> Result<()> {
    pool.write(
        "DELETE FROM art_chosen WHERE subject_kind = ?1 AND subject_id = ?2 AND role = ?3",
        params![slot.kind, slot.id, slot.role],
    )
}

/// What an admin chose for the `kind` title `id`: the URL of each picture, by
/// its role.
pub fn chosen(pool: &Pool, kind: &str, id: &str) -> Result<HashMap<String, String>> {
    pool.query_map(
        "SELECT role, url FROM art_chosen WHERE subject_kind = ?1 AND subject_id = ?2",
        params![kind, id],
        |r| Ok((r.get(0)?, r.get(1)?)),
    )
}

/// The URL of every chosen picture.
pub fn urls(conn: &Connection) -> Result<Vec<String>> {
    Ok(conn
        .prepare("SELECT DISTINCT url FROM art_chosen")?
        .query_map([], |r| r.get(0))?
        .collect::<rusqlite::Result<_>>()?)
}

#[cfg(test)]
mod tests;
