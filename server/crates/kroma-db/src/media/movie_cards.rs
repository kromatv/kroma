use anyhow::Result;

use kroma_domain::MediaItem;

use crate::{attach_files_only, row_to_item, Pool, ITEM_COLS};

/// The tables [`list_movie_cards`] reads, besides the overlay's
/// [`crate::localize::LOCALIZED_FROM`].
pub const MOVIE_CARDS_FROM: &[&str] = &["items", "files"];

/// What every movie card is cut from, in `locale`: [`super::list_movies`]
/// with each movie's files, but neither its markers nor its loudness.
pub fn list_movie_cards(pool: &Pool, locale: &str) -> Result<Vec<MediaItem>> {
    let mut movies = {
        let conn = pool.get()?;
        let mut movies = conn
            .prepare(&format!(
                "SELECT {ITEM_COLS} FROM items WHERE kind != 'episode' AND absent_since IS NULL \
                 ORDER BY title COLLATE NOCASE"
            ))?
            .query_map([], row_to_item)?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        attach_files_only(&conn, &mut movies)?;
        movies
    };
    crate::localize::overlay_items(pool, &mut movies, locale)?;
    Ok(movies)
}
