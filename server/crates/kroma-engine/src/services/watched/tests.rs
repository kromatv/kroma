use std::cell::Cell;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::time::Duration;

use super::*;
use crate::db::testing::temp_pool;

fn libraries(pool: &Pool) -> Result<i64> {
    let conn = pool.get()?;
    Ok(conn.query_row("SELECT count(*) FROM libraries", [], |row| row.get(0))?)
}

fn add_library(pool: &Pool, id: &str) {
    pool.execute(
        "INSERT INTO libraries (id,name,kind,path,added_at) VALUES (?1,?1,'movie','/x','t')",
        [id],
    )
    .unwrap();
}

fn set_setting(pool: &Pool, key: &str) {
    pool.execute(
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

#[test]
fn a_value_held_is_answered_while_another_key_is_being_read() {
    let pool = temp_pool("watched-by-meanwhile");
    let watched = WatchedBy::new(&pool, &["libraries"]);
    watched.get(&pool, "fr", libraries).unwrap();

    let en = watched
        .get(&pool, "en", |pool| {
            let fr = watched.get(pool, "fr", |_| anyhow::bail!("not held"))?;
            Ok(*fr + 10)
        })
        .unwrap();

    assert_eq!(*en, 10);
}

#[test]
fn the_last_value_read_is_answered_though_a_watched_table_moved() {
    let pool = temp_pool("watched-by-last");
    let watched = WatchedBy::new(&pool, &["libraries"]);
    watched.get(&pool, "fr", libraries).unwrap();
    add_library(&pool, "films");

    let (fr, en) = (watched.last(&"fr"), watched.last(&"en"));

    assert_eq!(fr.as_deref(), Some(&0));
    assert!(en.is_none());
}

#[test]
fn two_callers_who_need_the_same_read_share_one() {
    let pool = temp_pool("watched-by-shared");
    let watched = WatchedBy::new(&pool, &["libraries"]);
    let reads = AtomicUsize::new(0);
    let slowly = |pool: &Pool| {
        reads.fetch_add(1, Ordering::SeqCst);
        std::thread::sleep(Duration::from_millis(100));
        libraries(pool)
    };

    std::thread::scope(|scope| {
        for _ in 0..4 {
            scope.spawn(|| watched.get(&pool, "fr", slowly).unwrap());
        }
    });

    assert_eq!(reads.load(Ordering::SeqCst), 1);
}

#[test]
fn a_key_asked_for_is_read_ahead_once_a_watched_table_moved() {
    let pool = temp_pool("watched-by-ahead");
    let watched = WatchedBy::new(&pool, &["libraries"]);
    watched.get(&pool, "fr", libraries).unwrap();
    add_library(&pool, "films");

    watched
        .read_ahead(&pool, |pool, _| libraries(pool))
        .unwrap();
    let held = watched
        .get(&pool, "fr", |_| anyhow::bail!("read by the caller"))
        .unwrap();

    assert_eq!(*held, 1);
}

#[test]
fn only_a_key_asked_for_and_moved_is_read_ahead() {
    let pool = temp_pool("watched-by-ahead-asked");
    let watched = WatchedBy::new(&pool, &["libraries"]);
    let reads = Cell::new(Vec::new());
    watched.get(&pool, "fr", libraries).unwrap();

    watched
        .read_ahead(&pool, |pool, key| {
            reads.set([reads.take(), vec![key]].concat());
            libraries(pool)
        })
        .unwrap();

    assert!(reads.take().is_empty());
    assert!(watched
        .get(&pool, "en", |_| anyhow::bail!("not held"))
        .is_err());
}

#[test]
fn a_value_that_could_not_be_read_ahead_is_read_by_the_next_caller() {
    let pool = temp_pool("watched-ahead-failed");
    let watched = Watched::new(&pool, &["libraries"]);
    watched.get(&pool, libraries).unwrap();
    add_library(&pool, "films");

    let ahead = watched.read_ahead(&pool, |_| anyhow::bail!("the disk is gone"));
    let next = watched.get(&pool, libraries).unwrap();

    assert!(ahead.is_err());
    assert_eq!(*next, 1);
}

#[test]
fn the_generation_moves_with_a_write_to_a_watched_table_only() {
    let pool = temp_pool("watched-generation");
    let watched = Watched::<i64>::new(&pool, &["libraries"]);
    let start = watched.generation();

    set_setting(&pool, "theme");
    let after_other = watched.generation();
    add_library(&pool, "films");
    let after_watched = watched.generation();

    assert_eq!(after_other, start);
    assert_ne!(after_watched, start);
}
