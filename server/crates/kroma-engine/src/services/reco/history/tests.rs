use std::collections::HashSet;

use super::*;
use crate::state::SharedState;
use crate::test_support::tables::{tables_read, unwatched};
use crate::test_support::{seed_movie, seed_show_episode, test_state};

const ANN: &str = "ann";
const PLAYED: i64 = 90;

fn a_household() -> SharedState {
    let state = test_state();
    state.sql(
        "INSERT INTO users (id,email,username,password_hash,created_at) \
         VALUES ('ann','ann@example.test','ann','x','t')",
    );
    seed_movie(&state, "film");
    seed_movie(&state, "saved");
    seed_movie(&state, "hated");
    seed_show_episode(&state, "show", "pilot");
    state
}

fn of_ann(state: &SharedState) -> History {
    state.listings.histories.of(&state.db, &(ANN.into(), PLAYED)).unwrap()
}

fn stopped_midway(state: &SharedState, item: &str) {
    db::upsert_progress(&state.db, ANN, item, 300_000, Some(600_000)).unwrap();
}

#[test]
fn what_was_played_and_what_was_refused_are_told_apart_from_what_was_saved() {
    let state = a_household();
    stopped_midway(&state, "pilot");
    db::add_to_list(&state.db, ANN, "saved").unwrap();
    db::mark_not_interested(&state.db, ANN, "hated").unwrap();

    let history = of_ann(&state);

    assert_eq!(history.len(), 3);
    assert_eq!(begun(&history), HashSet::from(["show".to_string()]));
    assert_eq!(refused(&history), HashSet::from(["hated".to_string()]));
}

#[test]
fn a_held_history_tells_what_was_done_since() {
    let state = a_household();
    stopped_midway(&state, "film");
    of_ann(&state);

    db::mark_not_interested(&state.db, ANN, "film").unwrap();
    let said = of_ann(&state);
    db::unmark_not_interested(&state.db, ANN, "film").unwrap();
    stopped_midway(&state, "pilot");
    let after = of_ann(&state);

    assert!(refused(&said).contains("film"));
    assert!(refused(&after).is_empty());
    assert_eq!(begun(&after), HashSet::from(["film".to_string(), "show".to_string()]));
}

#[test]
fn a_write_to_any_table_what_was_played_is_read_from_lets_it_go() {
    kroma_perf::install();
    let state = a_household();

    let opened = tables_read(&state.db, "history.test", || {
        db::titles_played(&state.db, ANN, PLAYED).unwrap();
    });

    assert_eq!(unwatched(&opened, db::TITLES_PLAYED_FROM), Vec::<String>::new());
}
