//! Per-user library visibility: the grant stored on an account, and which
//! library a title belongs to so a caller can weigh one against the other.

use std::collections::HashMap;

use super::{params, Connection, Pool, Result};
use crate::Statements;

use kroma_domain::{LibraryScope, RequestKind};

/// Replace an account's library grant. [`LibraryScope::All`] clears the column,
/// which is also how every account reads before an admin has ever set one.
pub fn set_user_libraries(pool: &Pool, user_id: &str, scope: &LibraryScope) -> Result<()> {
    let stored = crate::rows::stored_library_scope(scope)?;
    pool.write(
        "UPDATE users SET libraries = ?2 WHERE id = ?1",
        params![user_id, stored],
    )
}

/// The library of each named item, skipping ids nothing matches.
pub fn item_libraries(pool: &Pool, item_ids: &[String]) -> Result<HashMap<String, String>> {
    let rows: HashMap<String, String> = pool.get()?.query_in(
        item_ids,
        |ph| format!("SELECT id,library FROM items WHERE id IN ({ph})"),
        |r| Ok((r.get(0)?, r.get(1)?)),
    )?;
    Ok(rows)
}

/// Every catalogue row matched to `tmdb_id`, as `(id, library)`: movie and video
/// items for [`RequestKind::Movie`], shows for [`RequestKind::Show`].
///
/// `video` items count as movies: enrichment resolves both against TMDB's movie
/// namespace. Joined back to `items` / `shows` so a stale core row for a deleted
/// title never matches. A film whose file is gone is left out; a show stays as
/// long as it has a row.
pub fn titles_by_tmdb(
    conn: &Connection,
    kind: RequestKind,
    tmdb_id: u64,
) -> rusqlite::Result<Vec<(String, String)>> {
    let sql = match kind {
        RequestKind::Movie => {
            "SELECT i.id, i.library FROM metadata_core c JOIN items i ON i.id = c.subject_id \
             WHERE c.subject_kind = 'item' AND c.tmdb_id = ?1 AND i.kind IN ('movie', 'video') \
               AND i.absent_since IS NULL"
        }
        RequestKind::Show => {
            "SELECT s.id, s.library FROM metadata_core c JOIN shows s ON s.id = c.subject_id \
             WHERE c.subject_kind = 'show' AND c.tmdb_id = ?1"
        }
    };
    conn.query_map(sql, params![tmdb_id as i64], |r| Ok((r.get(0)?, r.get(1)?)))
}

/// The first catalogue row matched to `tmdb_id`, whichever library it is in.
pub fn title_by_tmdb(
    conn: &Connection,
    kind: RequestKind,
    tmdb_id: u64,
) -> rusqlite::Result<Option<String>> {
    Ok(titles_by_tmdb(conn, kind, tmdb_id)?
        .into_iter()
        .next()
        .map(|(id, _)| id))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::testing::temp_pool;

    fn seeded() -> crate::testing::TempPool {
        let pool = temp_pool("visibility");
        pool.sql(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('films','Films','movies','/m','t');\
             INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('series','Series','shows','/s','t');\
             INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m1','movie','A','mkv','films','t');\
             INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('e1','episode','B','mkv','series','t');\
             INSERT INTO shows (id,title,library,added_at) VALUES ('s1','S','series','t');\
             INSERT INTO users (id,email,username,password_hash,permissions,created_at) VALUES ('u1','a@b.c','alice','h','[\"playback\"]','t');",
        );
        pool
    }

    #[test]
    fn a_batch_lookup_answers_only_for_the_ids_that_exist() {
        let pool = seeded();

        let found = item_libraries(&pool, &["m1".into(), "e1".into(), "ghost".into()]).unwrap();

        assert_eq!(found.len(), 2);
        assert_eq!(found.get("m1").map(String::as_str), Some("films"));
        assert_eq!(found.get("e1").map(String::as_str), Some("series"));
        assert!(item_libraries(&pool, &[]).unwrap().is_empty());
    }

    #[test]
    fn a_title_matched_in_two_libraries_answers_from_both() {
        let pool = seeded();
        let conn = pool.get().unwrap();
        pool.sql(
            "INSERT INTO items (id,kind,title,container,library,added_at) VALUES ('m2','movie','A','mkv','series','t');\
             INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at) VALUES ('item','m1',603,0),('item','m2',603,0),('item','e1',603,0),('show','s1',603,0);",
        );

        let mut movies = titles_by_tmdb(&conn, RequestKind::Movie, 603).unwrap();
        let shows = titles_by_tmdb(&conn, RequestKind::Show, 603).unwrap();

        movies.sort();
        assert_eq!(
            movies,
            [
                ("m1".into(), "films".into()),
                ("m2".into(), "series".into())
            ]
        );
        assert_eq!(shows, [("s1".to_string(), "series".to_string())]);
    }

    #[test]
    fn a_film_whose_file_is_gone_is_no_longer_a_catalogue_title() {
        let pool = seeded();
        let conn = pool.get().unwrap();
        pool.sql(
            "INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at) VALUES ('item','m1',603,0);\
             UPDATE items SET absent_since = 1 WHERE id = 'm1';",
        );

        assert!(titles_by_tmdb(&conn, RequestKind::Movie, 603)
            .unwrap()
            .is_empty());
    }

    #[test]
    fn a_grant_round_trips_through_the_account_row() {
        let pool = seeded();

        assert_eq!(
            crate::user_by_id(&pool, "u1").unwrap().unwrap().libraries,
            LibraryScope::All
        );

        set_user_libraries(&pool, "u1", &LibraryScope::Only(vec!["films".into()])).unwrap();
        assert_eq!(
            crate::user_by_id(&pool, "u1").unwrap().unwrap().libraries,
            LibraryScope::Only(vec!["films".into()])
        );

        set_user_libraries(&pool, "u1", &LibraryScope::All).unwrap();
        assert_eq!(
            crate::user_by_id(&pool, "u1").unwrap().unwrap().libraries,
            LibraryScope::All
        );
    }
}
