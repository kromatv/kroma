use super::run;
use crate::services::jobs::JobContext;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

fn lines(state: &SharedState) -> Vec<String> {
    crate::db::list_job_logs(&state.db, "test-run", 50)
        .unwrap()
        .into_iter()
        .map(|log| format!("{}: {}", log.level, log.message))
        .collect()
}

#[test]
fn with_nothing_finished_the_job_says_there_is_nothing_to_replay() {
    let state = test_state();
    seed_movie(&state, "itm-1");

    run(&JobContext::for_test(state.clone())).unwrap();

    let lines = lines(&state);
    assert_eq!(lines.len(), 1, "{lines:?}");
    assert!(lines[0].starts_with("warn: nobody finished a title"), "{lines:?}");
}

#[test]
fn a_finished_film_is_replayed_and_every_variant_reported() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    seed_movie(&state, "itm-2");
    let user = kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[]).unwrap();
    kroma_db::upsert_progress(&state.db, &user.id, "itm-1", 7_100_000, Some(7_200_000)).unwrap();

    run(&JobContext::for_test(state.clone())).unwrap();

    let lines = lines(&state);
    assert!(lines[0].starts_with("info: replaying 1 titles"), "{lines:?}");
    assert!(lines[1].contains("1 titles first watched by 1 viewers over the last 180 days"), "{lines:?}");
    assert!(lines.iter().any(|line| line.starts_with("info: home: For You held")), "{lines:?}");
    assert!(lines.iter().any(|line| line.starts_with("info: taste alone:")), "{lines:?}");
    assert!(lines.last().unwrap().contains("For You has noted nothing it showed yet"), "{lines:?}");
}
