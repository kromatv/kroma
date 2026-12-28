use std::sync::{Arc, PoisonError};

use super::{bands, now_ms, BandAsk, Browse, BrowseSort, Key, DAY_MS};
use crate::db;
use crate::model::Section;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

fn catalogue(state: &SharedState) {
    for i in 0..6 {
        seed_movie(state, &format!("m{i}"));
    }
}

fn viewer(state: &SharedState, name: &str) -> String {
    db::create_user(&state.db, &format!("{name}@t.dev"), name, "h", &[])
        .unwrap()
        .id
}

fn today() -> i64 {
    now_ms().div_euclid(DAY_MS)
}

fn films<'a>(user_id: &'a str, sort: BrowseSort, day: i64) -> BandAsk<'a> {
    BandAsk {
        user_id,
        locale: "en",
        browse: Browse::Movies,
        sort,
        day,
    }
}

fn held_day(state: &SharedState, ask: BandAsk) -> Option<i64> {
    let key = Key {
        band: Some((ask.browse, ask.sort)),
        ..Key::new(ask.user_id, ask.locale)
    };
    let shelf = &state.home.bands;
    let held = shelf.held.lock().unwrap_or_else(PoisonError::into_inner);
    held.get(&key).map(|entry| entry.stamp.inputs.day)
}

fn built_behind(state: &SharedState, ask: BandAsk, held: &Arc<Vec<Section>>) -> Arc<Vec<Section>> {
    for _ in 0..500 {
        let next = bands(state, &state.db, ask);
        if !Arc::ptr_eq(&next, held) {
            return next;
        }
        std::thread::sleep(std::time::Duration::from_millis(10));
    }
    panic!("no sections were built behind the ones held");
}

#[test]
fn a_second_visit_on_the_same_day_is_served_the_same_sections() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let ask = films(&ann, BrowseSort::Added, today());

    let first = bands(&state, &state.db, ask);
    let second = bands(&state, &state.db, ask);

    assert!(Arc::ptr_eq(&first, &second));
}

#[test]
fn a_visit_whose_state_cannot_be_read_is_built_and_not_kept() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let ask = films(&ann, BrowseSort::Added, today());
    state.sql("DROP TABLE watched");

    let served = bands(&state, &state.db, ask);

    assert!(!served.is_empty());
    assert_eq!(held_day(&state, ask), None);
}

#[test]
fn the_sections_of_the_day_before_are_served_while_the_new_day_s_build_behind() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");
    let tomorrow = films(&ann, BrowseSort::Added, today() + 1);
    let yesterday = bands(&state, &state.db, films(&ann, BrowseSort::Added, today()));

    let served = bands(&state, &state.db, tomorrow);
    let fresh = built_behind(&state, tomorrow, &yesterday);

    assert!(Arc::ptr_eq(&yesterday, &served));
    assert!(Arc::ptr_eq(&fresh, &bands(&state, &state.db, tomorrow)));
    assert_eq!(held_day(&state, tomorrow), Some(tomorrow.day));
}

#[test]
fn each_order_of_a_page_is_held_apart() {
    let state = test_state();
    catalogue(&state);
    let ann = viewer(&state, "ann");

    let added = bands(&state, &state.db, films(&ann, BrowseSort::Added, today()));
    let titled = bands(&state, &state.db, films(&ann, BrowseSort::Title, today()));

    assert!(!Arc::ptr_eq(&added, &titled));
    assert_eq!(
        held_day(&state, films(&ann, BrowseSort::Added, 0)),
        Some(today())
    );
    assert_eq!(
        held_day(&state, films(&ann, BrowseSort::Title, 0)),
        Some(today())
    );
}
