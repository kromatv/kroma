use std::sync::Barrier;

use super::SearchEngine;
use crate::db;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

fn found(state: &SharedState, query: &str) -> Vec<String> {
    let hits = state.search.search(query, 5);
    hits.into_iter().map(|hit| hit.id).collect()
}

fn rename(pool: &db::Pool, title: &str) {
    let sql = format!("UPDATE items SET title = '{title}' WHERE id = 'itm-1'");
    pool.execute(&sql, []).unwrap();
}

#[test]
fn a_reindex_with_nothing_written_through_the_pool_keeps_the_index_it_has() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    state.search.reindex_from_db(&state.db).unwrap();
    let elsewhere = db::open(state.db.path()).unwrap();
    rename(&elsewhere, "Elsewhere");

    state.search.reindex_from_db(&state.db).unwrap();

    assert_eq!(found(&state, "Title itm-1"), ["itm-1"]);
    assert!(found(&state, "Elsewhere").is_empty());
}

#[test]
fn a_title_renamed_since_the_last_rebuild_is_found_by_its_new_name_after_the_next() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    state.search.reindex_from_db(&state.db).unwrap();
    rename(&state.db, "Renamed");

    state.search.reindex_from_db(&state.db).unwrap();

    assert_eq!(found(&state, "Renamed"), ["itm-1"]);
}

#[test]
fn an_index_built_from_slices_is_built_from_the_database_again_on_the_next_reindex() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    state.search.reindex_from_db(&state.db).unwrap();
    state.search.rebuild(&[], &[], &[]).unwrap();

    state.search.reindex_from_db(&state.db).unwrap();

    assert_eq!(found(&state, "Title itm-1"), ["itm-1"]);
}

#[test]
fn a_search_made_before_the_first_rebuild_waits_for_it() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    let before = found(&state, "Title itm-1");

    state.search.ready(&state.db).unwrap();

    assert!(before.is_empty());
    assert_eq!(found(&state, "Title itm-1"), ["itm-1"]);
}

#[test]
fn a_search_made_after_the_first_rebuild_does_not_wait_for_the_next() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    state.search.ready(&state.db).unwrap();
    rename(&state.db, "Renamed");

    state.search.ready(&state.db).unwrap();

    assert!(found(&state, "Renamed").is_empty());
    assert_eq!(found(&state, "Title itm-1"), ["itm-1"]);
}

#[test]
fn searches_made_together_as_the_server_starts_build_the_index_once() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    let search = SearchEngine::new().unwrap();
    let together = Barrier::new(8);

    std::thread::scope(|scope| {
        for _ in 0..8 {
            scope.spawn(|| {
                together.wait();
                search.ready(&state.db).unwrap();
                rename(&state.db, "Renamed");
            });
        }
    });

    assert!(search.search("Renamed", 5).is_empty());
    assert_eq!(search.search("Title itm-1", 5).len(), 1);
}
