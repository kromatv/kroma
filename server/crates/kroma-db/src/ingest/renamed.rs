//! What people kept of a title goes with its file when the name of that file
//! reads as another title than it did (LIB-46): a new version of the server may
//! read a name better than the one that filed it.

use anyhow::Result;
use rusqlite::Transaction;

// Each table where a person or the owner said something of a title, and the
// column that names the title.
const KEPT: [(&str, &str); 15] = [
    ("progress", "item_id"),
    ("watched", "item_id"),
    ("watch_removals", "item_id"),
    ("my_list", "item_id"),
    ("small_downloads", "item_id"),
    ("titles_suggested", "title_id"),
    ("downloaded_subtitles", "item_id"),
    ("play_history", "item_id"),
    ("reactions", "title_id"),
    ("profile_title_rules", "title_id"),
    ("tmdb_pin", "subject_id"),
    ("title_edits", "subject_id"),
    ("art_chosen", "subject_id"),
    ("reports", "subject_id"),
    ("notifications", "subject_id"),
];

/// A title or a show, by the id it had and the id its files now have.
pub(super) struct Renamed<'a> {
    pub before: &'a str,
    pub now: &'a str,
}

/// Follows a file that moved from one title to another, and from the one's show
/// to the other's.
pub(super) fn follow_file(tx: &Transaction, title: &Renamed) -> Result<()> {
    hand_over(tx, "items", title)?;
    let show = |item: &str| -> rusqlite::Result<Option<String>> {
        tx.prepare_cached("SELECT show_id FROM items WHERE id = ?1")?
            .query_row([item], |row| row.get(0))
    };
    match (show(title.before)?, show(title.now)?) {
        (Some(before), Some(now)) if before != now => {
            let show = Renamed {
                before: &before,
                now: &now,
            };
            hand_over(tx, "shows", &show)
        }
        _ => Ok(()),
    }
}

// Nothing is taken from a title that still has a file, and what the other one
// already holds stays.
fn hand_over(tx: &Transaction, titles: &str, Renamed { before, now }: &Renamed) -> Result<()> {
    if has_a_file(tx, before)? {
        return Ok(());
    }
    for (table, column) in KEPT {
        tx.prepare_cached(&format!(
            "UPDATE OR IGNORE {table} SET {column} = ?2 WHERE {column} = ?1"
        ))?
        .execute([before, now])?;
    }
    tx.prepare_cached(&format!(
        "UPDATE {titles} SET added_at = (SELECT added_at FROM {titles} WHERE id = ?1) \
         WHERE id = ?2 AND added_at > (SELECT added_at FROM {titles} WHERE id = ?1)"
    ))?
    .execute([before, now])?;
    Ok(())
}

fn has_a_file(tx: &Transaction, title: &str) -> Result<bool> {
    Ok(tx
        .prepare_cached(
            "SELECT EXISTS (SELECT 1 FROM files JOIN items ON items.id = files.item_id \
             WHERE items.id = ?1 OR items.show_id = ?1)",
        )?
        .query_row([title], |row| row.get(0))?)
}

#[cfg(test)]
mod tests;
