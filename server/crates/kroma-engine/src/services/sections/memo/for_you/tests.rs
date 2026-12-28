use std::sync::Arc;

use super::{for_you, ROW_LEN};
use crate::db;
use crate::infra::events::ServerEvent;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

fn library(films: usize) -> (SharedState, String) {
    let state = test_state();
    for film in 0..films {
        seed_movie(&state, &format!("m{film}"));
    }
    let ann = db::create_user(&state.db, "ann@t.dev", "ann", "h", &[]).unwrap().id;
    (state, ann)
}

#[test]
fn a_second_visit_with_nothing_changed_is_served_the_same_films() {
    let (state, ann) = library(6);
    let first = for_you(&state, &state.db, &ann).unwrap();

    let second = for_you(&state, &state.db, &ann).unwrap();

    assert_eq!(first.len(), 6);
    assert!(Arc::ptr_eq(&first, &second));
}

#[test]
fn a_row_holds_thirty_films_at_most() {
    let (state, ann) = library(ROW_LEN + 1);

    let films = for_you(&state, &state.db, &ann).unwrap();

    assert_eq!(films.len(), 30);
}

#[test]
fn a_film_begun_since_is_left_out_of_the_held_films() {
    let (state, ann) = library(6);
    let first = for_you(&state, &state.db, &ann).unwrap();

    db::upsert_progress(&state.db, &ann, "m0", 60_000, Some(600_000)).unwrap();
    let served = for_you(&state, &state.db, &ann).unwrap();

    let mut left = Vec::clone(&first);
    left.retain(|film| film != "m0");
    assert_eq!(*served, left);
}

#[test]
fn a_catalogue_that_moved_ranks_the_films_again() {
    let (state, ann) = library(2);
    for_you(&state, &state.db, &ann).unwrap();
    seed_movie(&state, "m2");

    state.events.publish(ServerEvent::ItemUpdated { id: "m2".into() });
    let films = for_you(&state, &state.db, &ann).unwrap();

    assert!(films.contains(&"m2".to_string()));
}

#[test]
fn films_that_cannot_be_ranked_are_none_and_are_not_remembered() {
    let (state, ann) = library(2);
    state.sql("DROP TABLE item_vectors");

    let films = for_you(&state, &state.db, &ann);

    assert!(films.is_none());
    assert!(state.home.films_held(&ann).is_none());
}
