use super::super::fixtures::{finish, seed_many, viewer};
use super::super::Grounds;
use super::{laid, named, plan};
use crate::services::reco::genre::{COMEDY, HORROR, SCIENCE_FICTION};
use crate::state::SharedState;
use crate::test_support;

fn rows_and_statements(state: &SharedState, user: &str) -> (usize, u64) {
    let grounds = Grounds::read(state, &state.db, user);
    let board = grounds.board(state, &state.db, "en");
    let drafts = plan(&board, true, named(&board));
    let scope = kroma_perf::profiler().job("page.lay").expect("measuring is on");

    let sections = {
        let _entered = scope.enter();
        laid(&board, drafts)
    };

    let finished = kroma_perf::profiler().finish(&scope, None, None);
    let statements = finished.kinds.get("sql").map_or(0, |part| part.count);
    (sections.len(), statements)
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
