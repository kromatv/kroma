use std::sync::Arc;

use crate::db::testing::{temp_pool, TempPool};
use crate::db::Pool;
use crate::services::listings::Listings;

fn with_a_film(tag: &str) -> TempPool {
    let pool = temp_pool(tag);
    for sql in [
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES ('m','m','movies','/x','t')",
        "INSERT INTO items (id,kind,title,container,library,added_at) \
             VALUES ('dune','movie','Dune','mkv','m','t')",
        "INSERT INTO files (id,item_id,abs_path,size) VALUES ('f','dune','/m/dune.mkv',10)",
    ] {
        pool.execute(sql, []).unwrap();
    }
    pool
}

fn identify(pool: &Pool) {
    pool.execute(
        "INSERT INTO metadata_core (subject_kind,subject_id,tmdb_id,updated_at) \
             VALUES ('item','dune',438631,0)",
        [],
    )
    .unwrap();
}

#[test]
fn the_titles_of_the_library_are_read_once() {
    let pool = with_a_film("library-titles-once");
    let list = Listings::new(&pool);

    let first = list.library_titles(&pool).unwrap();
    let again = list.library_titles(&pool).unwrap();

    assert_eq!((first[0].title.as_str(), first[0].size_bytes), ("Dune", 10));
    assert!(Arc::ptr_eq(&first, &again));
}

#[test]
fn a_title_identified_since_is_read_again() {
    let pool = with_a_film("library-titles-again");
    let list = Listings::new(&pool);
    let before = list.library_titles(&pool).unwrap();
    let start = list.generation();

    identify(&pool);
    let after = list.library_titles(&pool).unwrap();

    assert_eq!((before[0].tmdb_id, after[0].tmdb_id), (None, Some(438_631)));
    assert_ne!(list.generation(), start);
}

#[test]
fn a_list_asked_for_once_is_read_ahead_of_the_next_ask() {
    let pool = with_a_film("library-titles-ahead");
    let list = Listings::new(&pool);
    list.library_titles(&pool).unwrap();
    identify(&pool);

    list.read_ahead(&pool).unwrap();
    let held = list.library_titles.get(&pool, |_| anyhow::bail!("read by the caller"));

    assert_eq!(held.unwrap()[0].tmdb_id, Some(438_631));
}
