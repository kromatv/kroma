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

    note_shown(&state, &user, &sections).expect("a first visit is noted").await.unwrap();
    let again = note_shown(&state, &user, &sections);

    let head: Vec<&str> = ids_of(row(&sections, FOR_YOU).unwrap()).into_iter().take(HEAD).collect();
    let mut expected: Vec<String> = head.iter().map(|id| id.to_string()).collect();
    expected.sort();
    assert_eq!(noted(&state), expected);
    assert!(again.is_none());
}

#[tokio::test]
async fn a_head_that_moves_is_noted_again_and_a_home_without_for_you_is_not() {
    let state = test_support::test_state();
    seed_many(&state, "m", 14, &[COMEDY]);
    let user = viewer(&state, "bob");
    let mut sections = build_home(&state, &state.db, "en", &user);
    note_shown(&state, &user, &sections).unwrap().await.unwrap();

    sections.iter_mut().find(|s| s.id == FOR_YOU).unwrap().items.remove(0);
    let after_move = note_shown(&state, &user, &sections);
    sections.retain(|s| s.id != FOR_YOU);
    let without = note_shown(&state, &user, &sections);

    after_move.expect("a new head is noted").await.unwrap();
    assert!(without.is_none());
}
