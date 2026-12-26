use kroma_primitives::now_secs;

use super::run;
use crate::services::jobs::test_support::run_log;
use crate::services::jobs::JobContext;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

#[test]
fn with_nothing_finished_the_job_says_there_is_nothing_to_replay() {
    let state = test_state();
    seed_movie(&state, "itm-1");

    run(&JobContext::for_test(state.clone())).unwrap();

    let lines = run_log(&state);
    assert_eq!(lines.len(), 1, "{lines:?}");
    assert!(lines[0].starts_with("warn: nobody finished a title"), "{lines:?}");
}

fn finished_days_ago(days: &[u32]) -> SharedState {
    let state = test_state();
    let user = kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[]).unwrap();
    for (n, days) in days.iter().enumerate() {
        let id = format!("itm-{n}");
        seed_movie(&state, &id);
        kroma_db::upsert_progress(&state.db, &user.id, &id, 7_100_000, Some(7_200_000)).unwrap();
        state
            .db
            .execute(
                "UPDATE progress SET updated_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now', ?1) WHERE item_id = ?2",
                [format!("-{days} days"), id],
            )
            .unwrap();
    }
    state
}

#[test]
fn only_the_last_180_days_are_replayed() {
    let state = finished_days_ago(&[170, 190]);

    run(&JobContext::for_test(state.clone())).unwrap();

    let lines = run_log(&state);
    assert!(lines[0].starts_with("info: replaying 1 titles"), "{lines:?}");
}

#[test]
fn a_cancelled_replay_reports_the_titles_it_got_to() {
    let whole = finished_days_ago(&[1, 2]);
    let cancelled = finished_days_ago(&[1, 2]);

    run(&JobContext::for_test(whole.clone())).unwrap();
    run(&JobContext::cancelled_for_test(cancelled.clone())).unwrap();

    let (whole, cancelled) = (run_log(&whole), run_log(&cancelled));
    assert!(whole[1].contains("2 titles first watched"), "{whole:?}");
    assert!(cancelled[1].contains("1 titles first watched"), "{cancelled:?}");
}

#[test]
fn a_finished_film_is_replayed_and_every_variant_reported() {
    let state = test_state();
    seed_movie(&state, "itm-1");
    seed_movie(&state, "itm-2");
    let user = kroma_db::create_user(&state.db, "ana@t.dev", "Ana", "h", &[]).unwrap();
    kroma_db::upsert_progress(&state.db, &user.id, "itm-1", 7_100_000, Some(7_200_000)).unwrap();
    let suggested = kroma_db::Suggested {
        user_id: user.id,
        title_id: "itm-2".into(),
        at: now_secs() - 10 * 86_400,
    };
    kroma_db::note_suggested(&state.db, &suggested).unwrap();

    run(&JobContext::for_test(state.clone())).unwrap();

    let lines = run_log(&state);
    assert!(lines[0].starts_with("info: replaying 1 titles"), "{lines:?}");
    assert!(lines[1].contains("1 titles first watched by 1 viewers over the last 180 days"), "{lines:?}");
    assert!(lines.iter().any(|line| line.starts_with("info: home: For You held")), "{lines:?}");
    assert!(lines.iter().any(|line| line.starts_with("info: taste alone:")), "{lines:?}");
    assert!(lines[lines.len() - 3].contains("For You showed nothing yet"), "{lines:?}");
    let told = "The notifications showed 1 titles to 1 viewers; of the 1 first shown more than a week ago, 0";
    assert!(lines[lines.len() - 2].contains(told), "{lines:?}");
    assert!(lines.last().unwrap().contains("No page was noted yet"), "{lines:?}");
}

#[test]
fn the_rows_that_held_what_was_finished_are_told_of() {
    let days: Vec<u32> = (1..=12).collect();
    let state = finished_days_ago(&days);
    for n in 12..60 {
        seed_movie(&state, &format!("itm-{n}"));
    }

    run(&JobContext::for_test(state.clone())).unwrap();

    let lines = run_log(&state);
    assert!(lines.iter().any(|line| line.starts_with("info: The rows of the home, over the")), "{lines:?}");
}
