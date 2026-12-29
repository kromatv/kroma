use super::*;
use crate::db::testing::temp_pool;
use crate::model::WatchThresholds;
use crate::state::SharedState;
use crate::test_support::tables::{tables_read, unwatched};
use crate::test_support::{seed_movie, seed_show_episode, test_state};

const ANN: &str = "ann";

fn ann() -> Watching {
    Watching {
        user_id: ANN.into(),
        thresholds: WatchThresholds::default(),
    }
}

fn a_household() -> SharedState {
    let state = test_state();
    state.sql(
        "INSERT INTO users (id,email,username,password_hash,created_at) \
         VALUES ('ann','ann@example.test','ann','x','t')",
    );
    seed_movie(&state, "film");
    seed_movie(&state, "kept");
    seed_show_episode(&state, "show", "pilot");
    state
}

fn factors(state: &SharedState) -> Vec<(String, f32)> {
    let favoured = state.listings.favoured.by(&state.db, &ann()).unwrap();
    let mut factors: Vec<(String, f32)> = favoured.iter().map(|(id, by)| (id.clone(), *by)).collect();
    factors.sort_by(|a, b| a.0.cmp(&b.0));
    factors
}

fn stopped_midway(state: &SharedState, item: &str) {
    db::upsert_progress(&state.db, ANN, item, 300_000, Some(600_000)).unwrap();
}

#[test]
fn a_title_saved_or_begun_is_favoured_from_the_next_search_on() {
    let state = a_household();
    let nothing = factors(&state);

    db::add_to_list(&state.db, ANN, "kept").unwrap();
    let saved = factors(&state);
    stopped_midway(&state, "film");
    let begun = factors(&state);

    assert_eq!(nothing, []);
    assert_eq!(saved, [("kept".to_string(), SAVED)]);
    assert_eq!(begun, [("film".to_string(), IN_PROGRESS), ("kept".to_string(), SAVED)]);
}

#[test]
fn a_saved_title_that_was_begun_ranks_as_begun() {
    let state = a_household();
    db::add_to_list(&state.db, ANN, "film").unwrap();
    stopped_midway(&state, "film");

    let factors = factors(&state);

    assert_eq!(factors, [("film".to_string(), IN_PROGRESS)]);
}

#[test]
fn an_episode_begun_favours_its_show_too() {
    let state = a_household();
    stopped_midway(&state, "pilot");

    let factors = factors(&state);

    assert_eq!(factors, [("pilot".to_string(), IN_PROGRESS), ("show".to_string(), IN_PROGRESS)]);
}

#[test]
fn an_account_that_does_nothing_is_not_read_again() {
    let state = a_household();
    stopped_midway(&state, "film");
    let favoured = &state.listings.favoured;

    let first = favoured.by(&state.db, &ann()).unwrap();
    let again = favoured.by(&state.db, &ann()).unwrap();

    assert!(Arc::ptr_eq(&first, &again));
}

#[test]
fn a_write_to_any_table_the_factors_are_read_from_lets_them_go() {
    kroma_perf::install();
    let state = a_household();
    db::add_to_list(&state.db, ANN, "kept").unwrap();
    stopped_midway(&state, "pilot");

    let opened = tables_read(&state.db, "favoured.test", || {
        assert_eq!(read(&state.db, &ann()).unwrap().len(), 3);
    });

    assert_eq!(unwatched(&opened, &favoured_from()), Vec::<String>::new());
}

#[test]
fn a_database_that_cannot_be_read_says_so() {
    let pool = temp_pool("favoured-gone");
    let favoured = Favoured::new(&pool);
    pool.get().unwrap().execute_batch("DROP TABLE my_list").unwrap();

    let read = favoured.by(&pool, &ann());

    assert!(read.is_err());
}
