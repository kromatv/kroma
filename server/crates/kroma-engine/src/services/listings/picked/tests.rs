use serde_json::json;

use super::*;
use crate::state::SharedState;
use crate::test_support::{seed_movie, seed_show_episode, test_state};

fn a_library() -> SharedState {
    let state = test_state();
    for film in ["one", "two", "three"] {
        seed_movie(&state, film);
    }
    seed_show_episode(&state, "first", "first-1");
    seed_show_episode(&state, "last", "last-1");
    state
}

fn asked(ids: &[&str]) -> Vec<String> {
    ids.iter().copied().map(String::from).collect()
}

fn cards(state: &SharedState, ids: &[&str]) -> Vec<MediaCard> {
    state.listings.picked_cards(&state.db, "en", &asked(ids)).unwrap()
}

fn shows(state: &SharedState, ids: &[&str]) -> Vec<Show> {
    state.listings.picked_shows(&state.db, "en", &asked(ids)).unwrap()
}

fn hold(state: &SharedState) {
    state.listings.movie_cards(&state.db, "en").unwrap();
    state.listings.shows(&state.db, None, "en").unwrap();
}

#[test]
fn titles_come_in_the_order_they_are_asked_in_whether_the_listing_is_held_or_not() {
    let state = a_library();
    let films = ["three", "gone", "one"];
    let series = ["last", "first", "gone"];

    let read = (cards(&state, &films), shows(&state, &series));
    hold(&state);
    let held = (cards(&state, &films), shows(&state, &series));

    let ids: Vec<&str> = read.0.iter().map(|card| card.id.as_str()).collect();
    assert_eq!(ids, ["three", "one"]);
    let ids: Vec<&str> = read.1.iter().map(|show| show.id.as_str()).collect();
    assert_eq!(ids, ["last", "first"]);
    assert_eq!(json!(read), json!(held));
}

#[test]
fn a_held_listing_answers_without_the_database() {
    let state = a_library();
    hold(&state);
    let elsewhere = crate::db::testing::temp_pool("picked-elsewhere");

    let films = state.listings.picked_cards(&elsewhere, "en", &asked(&["two"])).unwrap();
    let series = state.listings.picked_shows(&elsewhere, "en", &asked(&["last"])).unwrap();

    assert_eq!((films.len(), series.len()), (1, 1));
}

#[test]
fn a_title_written_since_is_read_by_its_id_and_the_listing_is_not() {
    let state = a_library();
    hold(&state);
    state.sql("UPDATE items SET title = 'Deux' WHERE id = 'two'");
    state.sql("UPDATE shows SET title = 'Dernière' WHERE id = 'last'");

    let films = cards(&state, &["two"]);
    let series = shows(&state, &["last"]);

    assert_eq!(films[0].title, "Deux");
    assert_eq!(series[0].title, "Dernière");
    assert!(state.listings.movie_cards.current(&"en").is_none());
    assert!(state.listings.shows.current(&"en").is_none());
}
