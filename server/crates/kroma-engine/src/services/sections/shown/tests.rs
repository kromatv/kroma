use super::*;
use crate::services::reco::genre::COMEDY;
use crate::services::sections::build_home;
use crate::services::sections::fixtures::{ids_of, row, seed_many, viewer};
use crate::test_support;

fn noted(state: &SharedState) -> Vec<String> {
    db::for_you_shown_since(&state.db, 0)
        .unwrap()
        .into_iter()
        .map(|shown| shown.title_id)
        .collect()
}

#[tokio::test]
async fn the_first_eight_titles_of_for_you_are_noted_once_a_day() {
    let state = test_support::test_state();
    seed_many(&state, "m", 14, &[COMEDY]);
    let user = viewer(&state, "ann");
    let sections = build_home(&state, &state.db, "en", &user);

    note_shown(&state, (&user, None), &sections).expect("a first visit is noted").await.unwrap();
    let again = note_shown(&state, (&user, None), &sections);

    let head: Vec<&str> = ids_of(row(&sections, FOR_YOU).unwrap()).into_iter().take(HEAD).collect();
    let mut expected: Vec<String> = head.iter().map(ToString::to_string).collect();
    expected.sort();
    assert_eq!(noted(&state), expected);
    assert!(again.is_none());
}

#[tokio::test]
async fn a_page_that_cannot_be_noted_is_served_all_the_same() {
    let state = test_support::test_state();
    seed_many(&state, "m", 14, &[COMEDY]);
    let user = viewer(&state, "ann");
    let sections = build_home(&state, &state.db, "en", &user);
    state.sql("DROP TABLE rows_shown");

    let noting = note_shown(&state, (&user, None), &sections).unwrap();

    assert!(noting.await.is_ok());
}

#[tokio::test]
async fn a_head_that_moves_is_noted_again_and_an_empty_home_is_not() {
    let state = test_support::test_state();
    seed_many(&state, "m", 14, &[COMEDY]);
    let user = viewer(&state, "bob");
    let mut sections = build_home(&state, &state.db, "en", &user);
    note_shown(&state, (&user, None), &sections).unwrap().await.unwrap();

    sections.iter_mut().find(|s| s.id == FOR_YOU).unwrap().items.remove(0);
    let after_move = note_shown(&state, (&user, None), &sections);
    let without = note_shown(&state, (&user, None), &[]);

    after_move.expect("a new head is noted").await.unwrap();
    assert!(without.is_none());
}

#[tokio::test]
async fn the_rows_of_the_first_home_of_a_day_are_noted_in_their_order() {
    let state = test_support::test_state();
    seed_many(&state, "m", 14, &[COMEDY]);
    let user = viewer(&state, "ann");
    let mut sections = build_home(&state, &state.db, "en", &user);
    sections.retain(|s| s.id != FOR_YOU);

    note_shown(&state, (&user, None), &sections).unwrap().await.unwrap();

    let shown = db::rows_shown(&state.db).unwrap();
    let noted: Vec<(usize, &str, usize)> =
        shown.iter().map(|s| (s.slot, s.row.section.as_str(), s.row.titles.len())).collect();
    assert!(shown.iter().all(|s| s.on.page == "home"));
    let served: Vec<(usize, &str, usize)> = sections
        .iter()
        .enumerate()
        .map(|(slot, s)| (slot, s.id.as_str(), s.items.len().min(HEAD)))
        .collect();
    assert!(!served.is_empty());
    assert_eq!(noted, served);
}

#[tokio::test]
async fn the_films_and_the_series_pages_are_noted_each_on_their_own_once_a_day() {
    let state = test_support::test_state();
    seed_many(&state, "m", 14, &[COMEDY]);
    let user = viewer(&state, "ann");
    let sections = build_home(&state, &state.db, "en", &user);
    let mut noted = Vec::new();

    for browse in [Some(Browse::Movies), Some(Browse::Shows), Some(Browse::Movies)] {
        let task = note_shown(&state, (&user, browse), &sections);
        noted.push(task.is_some());
        if let Some(task) = task {
            task.await.unwrap();
        }
    }

    let shown = db::rows_shown(&state.db).unwrap();
    let pages: Vec<&str> = shown.iter().filter(|s| s.slot == 0).map(|s| s.on.page.as_str()).collect();
    assert_eq!(noted, [true, true, false]);
    assert_eq!(pages, ["movies", "shows"]);
}
