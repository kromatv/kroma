use std::sync::Arc;

use super::*;
use crate::model::Section;
use crate::services::sections::memo::store_tests::stamp;
use crate::services::sections::memo::{Recalled, FRESH_FOR_MS};
use crate::test_support::test_state;

type Home = Arc<Vec<Section>>;

fn rebuilt() -> Recipe<Home, impl FnOnce(&SharedState, &Pool, &Key) -> Option<Home> + Send + 'static>
{
    Recipe::new(
        |memo| &memo.sections,
        Key::new("ann", "en"),
        |_, _, _| Some(Arc::new(Vec::new())),
    )
}

fn held(state: &SharedState) -> Home {
    let old = Home::default();
    state
        .home
        .sections
        .keep(Key::new("ann", "en"), stamp(0), Arc::clone(&old));
    old
}

#[test]
fn an_entry_built_behind_is_kept_fresh_for_the_next_visit() {
    let state = test_state();
    let old = held(&state);

    let build = rebuilt().build_behind(&state, &state.db, stamp(FRESH_FOR_MS));
    build.unwrap().join().unwrap();

    let next = state
        .home
        .sections
        .recall(&Key::new("ann", "en"), &stamp(FRESH_FOR_MS));
    assert!(matches!(next, Recalled::Fresh(home) if !Arc::ptr_eq(&home, &old)));
}

#[test]
fn one_build_runs_behind_an_entry_at_a_time() {
    let state = test_state();
    held(&state);
    let first = state
        .home
        .sections
        .claim(&Key::new("ann", "en"), FRESH_FOR_MS);

    let second = rebuilt().build_behind(&state, &state.db, stamp(FRESH_FOR_MS + 1));

    assert!(first);
    assert!(second.is_none());
}

#[test]
fn a_claim_whose_build_never_kept_lapses_after_two_minutes() {
    let state = test_state();
    held(&state);
    let key = Key::new("ann", "en");
    state.home.sections.claim(&key, 0);

    let early = state.home.sections.claim(&key, CLAIMED_FOR_MS - 1);
    let late = state.home.sections.claim(&key, CLAIMED_FOR_MS);

    assert!(!early);
    assert!(late);
}

#[test]
fn nothing_is_built_behind_an_entry_never_held() {
    let state = test_state();

    let build = rebuilt().build_behind(&state, &state.db, stamp(0));

    assert!(build.is_none());
}
