use std::cell::Cell;

use super::*;
use crate::db::testing::temp_pool;

fn libraries(pool: &Pool) -> Result<i64> {
    let conn = pool.get()?;
    Ok(conn.query_row("SELECT count(*) FROM libraries", [], |row| row.get(0))?)
}

fn add_library(pool: &Pool, id: &str) {
    pool.get()
        .unwrap()
        .execute(
            "INSERT INTO libraries (id,name,kind,path,added_at) VALUES (?1,?1,'movie','/x','t')",
            [id],
        )
        .unwrap();
}

fn set_setting(pool: &Pool, key: &str) {
    pool.get()
        .unwrap()
        .execute(
            "INSERT INTO settings (key,value,updated_at) VALUES (?1,'v','t')",
            [key],
        )
        .unwrap();
}

#[test]
fn the_value_is_read_once_while_no_watched_table_moves() {
    let pool = temp_pool("watched-held");
    let watched = Watched::new(&pool, &["libraries"]);
    let reads = Cell::new(0);
    let count = |pool: &Pool| {
        reads.set(reads.get() + 1);
        libraries(pool)
    };

    watched.get(&pool, count).unwrap();
    set_setting(&pool, "theme");
    let held = watched.get(&pool, count).unwrap();

    assert_eq!(*held, 0);
    assert_eq!(reads.get(), 1);
}

#[test]
fn a_write_to_a_watched_table_reads_the_value_again() {
    let pool = temp_pool("watched-moved");
    let watched = Watched::new(&pool, &["libraries"]);

    let before = watched.get(&pool, libraries).unwrap();
    add_library(&pool, "films");
    let after = watched.get(&pool, libraries).unwrap();

    assert_eq!((*before, *after), (0, 1));
}

#[test]
fn a_write_through_another_pool_goes_unseen() {
    let pool = temp_pool("watched-other-pool");
    let watched = Watched::new(&pool, &["libraries"]);
    let other = crate::db::init(pool.path()).unwrap();

    watched.get(&pool, libraries).unwrap();
    add_library(&other, "films");
    let held = watched.get(&pool, libraries).unwrap();

    assert_eq!(*held, 0);
}

#[test]
fn each_key_is_read_once_while_no_watched_table_moves() {
    let pool = temp_pool("watched-by-held");
    let watched = WatchedBy::new(&pool, &["libraries"]);
    let reads = Cell::new(0);
    let count = |pool: &Pool| {
        reads.set(reads.get() + 1);
        libraries(pool)
    };

    watched.get(&pool, "fr", count).unwrap();
    watched.get(&pool, "en", count).unwrap();
    watched.get(&pool, "fr", count).unwrap();

    assert_eq!(reads.get(), 2);
}

#[test]
fn a_write_to_a_watched_table_reads_every_key_again() {
    let pool = temp_pool("watched-by-moved");
    let watched = WatchedBy::new(&pool, &["libraries"]);
    watched.get(&pool, "fr", libraries).unwrap();
    watched.get(&pool, "en", libraries).unwrap();

    add_library(&pool, "films");
    let fr = watched.get(&pool, "fr", libraries).unwrap();
    let en = watched.get(&pool, "en", libraries).unwrap();

    assert_eq!((*fr, *en), (1, 1));
}
