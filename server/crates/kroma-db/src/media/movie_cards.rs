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

#[cfg(test)]
mod tests {
    use super::*;
    use crate::media::test_support::*;

    #[test]
    fn movie_cards_come_by_title_with_their_files_and_no_episode() {
        let p = pool();
        {
            let conn = p.get().unwrap();
            conn.execute_batch(
                "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('lib','L','movies','/x','t');
                 INSERT INTO items (id,kind,title,container,library,added_at)
                   VALUES ('e1','episode','Pilot','mkv','lib','t');",
            )
            .unwrap();
            seed_movie(&conn, "m1", "dune", "lib");
            seed_movie(&conn, "m2", "Arrival", "lib");
            seed_probed_file(&conn, "f1", "m1", "/media/m1.mkv", 3840);
        }

        let cards = list_movie_cards(&p, "en").unwrap();

        let seen: Vec<(&str, usize)> = cards
            .iter()
            .map(|card| (card.id.as_str(), card.files.len()))
            .collect();
        assert_eq!(seen, [("m2", 0), ("m1", 1)]);
    }
}
