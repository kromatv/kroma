use serde_json::json;

use super::super::fixtures::{finish, seed_many, viewer};
use super::super::{ArrangedHome, Grounds, HOME_ROWS_KEY, ROW_KINDS};
use super::{compose, laid, named, plan};
use crate::model::Section;
use crate::services::reco::genre::{COMEDY, HORROR, SCIENCE_FICTION};
use crate::state::SharedState;
use crate::test_support;

fn counted(lay: impl FnOnce() -> Vec<Section>) -> (usize, u64) {
    let scope = kroma_perf::profiler().job("page.lay").expect("measuring is on");

    let sections = {
        let _entered = scope.enter();
        lay()
    };

    let finished = kroma_perf::profiler().finish(&scope, None, None);
    let statements = finished.kinds.get("sql").map_or(0, |part| part.count);
    (sections.len(), statements)
}

fn rows_and_statements(state: &SharedState, user: &str) -> (usize, u64) {
    let grounds = Grounds::read(state, &state.db, user);
    let board = grounds.board(state, &state.db, "en");
    let drafts = plan(&board, named(&board));
    counted(|| laid(&board, drafts))
}

#[test]
fn a_page_of_many_rows_is_laid_in_as_many_statements_as_a_page_of_few() {
    kroma_perf::install();
    let few = test_support::test_state();
    seed_many(&few, "m", 14, &[COMEDY]);
    let few_viewer = viewer(&few, "few");
    let many = test_support::test_state();
    for (prefix, genre) in [("h", HORROR), ("c", COMEDY), ("s", SCIENCE_FICTION)] {
        seed_many(&many, prefix, 16, &[genre]);
    }
    let many_viewer = viewer(&many, "many");
    for id in ["h0", "h1", "c0", "s0"] {
        finish(&many, &many_viewer, id);
    }

    let (few_rows, few_statements) = rows_and_statements(&few, &few_viewer);
    let (many_rows, many_statements) = rows_and_statements(&many, &many_viewer);

    assert!(many_rows > few_rows, "{few_rows} rows, then {many_rows}");
    assert!(few_statements > 0, "nothing was counted");
    assert_eq!(many_statements, few_statements, "{few_rows} rows, then {many_rows}");
}

#[test]
fn a_home_the_admin_arranged_is_laid_in_no_more_statements_than_one_nobody_did() {
    kroma_perf::install();
    let state = test_support::test_state();
    for (prefix, genre) in [("h", HORROR), ("c", COMEDY), ("s", SCIENCE_FICTION)] {
        seed_many(&state, prefix, 16, &[genre]);
    }
    let user = viewer(&state, "ann");
    for id in ["h0", "h1", "c0", "s0"] {
        finish(&state, &user, id);
    }
    let grounds = Grounds::read(&state, &state.db, &user);
    let board = grounds.board(&state, &state.db, "en");
    let backwards: Vec<&str> = ROW_KINDS.iter().rev().copied().collect();
    let wanted = json!({ "order": backwards, "hidden": ["my-list"] });
    compose(&board, &ArrangedHome::default());

    let (rows, statements) = counted(|| compose(&board, &ArrangedHome::default()));
    state.settings.update_json(&state.db, HOME_ROWS_KEY, |_| wanted);
    let arranged = ArrangedHome::read(&state.settings);
    let (arranged_rows, arranged_statements) = counted(|| compose(&board, &arranged));

    assert!(rows > 3, "{rows} rows");
    assert_eq!(arranged_rows, rows + 1);
    assert!(arranged_statements <= statements, "{statements}, then {arranged_statements}");
}
