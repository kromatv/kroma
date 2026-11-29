use super::*;
use crate::db::testing::{temp_pool, TempPool};

fn line(message: &str) -> JobLog {
    JobLog {
        ts: 1,
        level: "info".into(),
        message: message.into(),
    }
}

fn written(pool: &TempPool) -> Vec<String> {
    db::list_job_logs(pool, "run-1", LINES_SHOWN)
        .unwrap()
        .into_iter()
        .map(|l| l.message)
        .collect()
}

fn refuse_log_writes(pool: &TempPool) {
    pool.get()
        .unwrap()
        .execute_batch(
            "CREATE TRIGGER no_logs BEFORE INSERT ON job_logs BEGIN SELECT RAISE(ABORT, 'full'); END",
        )
        .unwrap();
}

#[test]
fn lines_logged_within_a_second_arrive_together_in_order() {
    let pool = temp_pool("journal");
    let journal = Journal::new(0);
    for message in ["first", "second", "third"] {
        journal.record(line(message));
    }

    journal.write_due(&pool, "run-1", 999);
    let before_a_second = written(&pool);
    journal.write_due(&pool, "run-1", 1_000);

    assert!(before_a_second.is_empty());
    assert_eq!(written(&pool), ["first", "second", "third"]);
}

#[test]
fn a_write_that_fails_keeps_its_lines_for_the_next_one() {
    let pool = temp_pool("journal");
    let journal = Journal::new(0);
    journal.record(line("kept"));
    refuse_log_writes(&pool);

    journal.write_due(&pool, "run-1", 1_000);
    pool.get()
        .unwrap()
        .execute_batch("DROP TRIGGER no_logs")
        .unwrap();
    journal.record(line("after"));
    journal.write_due(&pool, "run-1", 2_000);

    assert_eq!(written(&pool), ["kept", "after"]);
}

#[test]
fn the_close_hands_every_unwritten_line_and_the_progress_to_its_write() {
    let journal = Journal::new(0);
    journal.record(line("one"));
    journal.note_progress(2, 4);
    journal.record(line("two"));

    let mut handed = (Vec::new(), None);
    journal.close(|last| {
        handed = (
            last.logs.iter().map(|l| l.message.clone()).collect(),
            last.progress,
        );
        true
    });

    assert_eq!(
        handed,
        (vec!["one".to_string(), "two".to_string()], Some((2, 4)))
    );
}

#[test]
fn a_line_logged_after_the_close_is_written_at_once() {
    let pool = temp_pool("journal");
    let journal = Journal::new(0);
    journal.close(|_| true);

    journal.record(line("late"));
    journal.write_due(&pool, "run-1", 0);

    assert_eq!(written(&pool), ["late"]);
}

#[test]
fn the_recent_window_holds_the_newest_lines_a_reader_is_shown() {
    let journal = Journal::new(0);

    for n in 0..=LINES_SHOWN {
        journal.record(line(&n.to_string()));
    }

    let recent = journal.recent();
    assert_eq!(recent.len(), LINES_SHOWN);
    assert_eq!(recent[0].message, "1");
}
