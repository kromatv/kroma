use super::super::test_support::{
    insert_job_log, last_one, line, logged_runs, messages, pool, run_with_a_log,
};
use super::super::*;

#[test]
fn job_logs_keep_the_newest_window_but_read_oldest_first() {
    let p = pool();
    insert_job_run(&p, "r1", "library.scan", "manual", 1).unwrap();
    for (ts, message) in [(1, "started"), (2, "halfway"), (3, "done")] {
        insert_job_log(&p, "r1", ts, message);
    }

    let messages = |limit| {
        list_job_logs(&p, "r1", limit)
            .unwrap()
            .into_iter()
            .map(|l| l.message)
            .collect::<Vec<_>>()
    };
    assert_eq!(messages(10), ["started", "halfway", "done"]);
    assert_eq!(
        messages(2),
        ["halfway", "done"],
        "a limit drops the OLDEST lines"
    );
    assert_eq!(list_job_logs(&p, "r1", 1).unwrap()[0].level, "info");
    assert!(list_job_logs(&p, "another-run", 10).unwrap().is_empty());
}

#[test]
fn a_log_whose_run_has_no_row_is_dropped_at_the_orphan_sweep() {
    let p = pool();
    run_with_a_log(&p, "r1", "library.scan", 1);
    insert_job_log(&p, "lost", 2, "the start never landed");

    let dropped = drop_orphan_job_logs(&p).unwrap();

    assert_eq!(dropped, 1);
    assert_eq!(logged_runs(&p), ["r1"]);
}

#[test]
fn a_journal_lands_its_lines_in_order_and_its_progress_in_one_write() {
    let p = pool();
    insert_job_run(&p, "r1", "library.scan", "manual", 1).unwrap();
    let logs = [line(5, "first"), line(5, "second"), line(4, "third")];
    let journal = RunJournal {
        progress: Some((3, 10)),
        logs: &logs,
    };

    write_run_journal(&p, "r1", &journal).unwrap();

    assert_eq!(messages(&p, "r1"), ["first", "second", "third"]);
    let run = last_one(&p, "r1");
    assert_eq!((run.progress_done, run.progress_total), (Some(3), Some(10)));
}

#[test]
fn a_journal_with_a_line_or_a_progress_to_write_is_not_empty() {
    let logs = [line(1, "one")];

    assert!(RunJournal::default().is_empty());
    assert!(
        !RunJournal {
            progress: None,
            logs: &logs
        }
        .is_empty()
    );
    assert!(
        !RunJournal {
            progress: Some((0, 1)),
            logs: &[]
        }
        .is_empty()
    );
}
