use super::test_support::{
    ended, last_one, line, logged_runs, messages, pool, run_with_a_log, start,
};
use super::*;

#[test]
fn a_write_against_a_held_lock_is_busy() {
    let p = pool();
    let holder = p.get().unwrap();
    holder.execute_batch("BEGIN IMMEDIATE").unwrap();
    let other = p.get().unwrap();
    other.busy_timeout(std::time::Duration::ZERO).unwrap();

    let err = other
        .execute("DELETE FROM job_runs", [])
        .map_err(anyhow::Error::from)
        .unwrap_err();

    assert!(is_busy(&err));
}

#[test]
fn a_missing_table_is_not_busy() {
    let p = pool();

    let err = p
        .get()
        .unwrap()
        .execute("DELETE FROM no_such_table", [])
        .map_err(anyhow::Error::from)
        .unwrap_err();

    assert!(!is_busy(&err));
}

#[test]
fn reconcile_flips_only_running_to_failed() {
    let p = pool();
    insert_job_run(&p, "r1", "cache.cleanup", "manual", 1).unwrap();
    insert_job_run(&p, "r2", "cache.cleanup", "manual", 1).unwrap();
    end_job_run(&p, &ended(start("r2"), RunJournal::default(), None)).unwrap();

    let n = reconcile_running_runs(&p).unwrap();
    assert_eq!(n, 1);

    let r1 = last_one(&p, "r1");
    assert_eq!(r1.status, "failed");
    assert!(r1.finished_at.is_some());
    assert!(r1.error.unwrap().contains("restart"));
    assert_eq!(last_one(&p, "r2").status, "success");
}

#[test]
fn a_job_counts_as_cut_short_only_while_its_newest_run_is_the_one_a_restart_ended() {
    let p = pool();
    let again = RunStart {
        id: "c2",
        key: "pipeline.credits",
        trigger: "manual",
        started_ms: 20,
    };
    let broken = RunStart {
        id: "s1",
        key: "library.scan",
        ..again
    };
    insert_job_run(&p, "m1", "pipeline.markers", "chain", 10).unwrap();
    insert_job_run(&p, "c1", "pipeline.credits", "chain", 10).unwrap();
    end_job_run(&p, &RunEnd::new(again, "success", 30)).unwrap();
    let failed = RunEnd {
        error: Some("the disk went away"),
        ..RunEnd::new(broken, "failed", 30)
    };
    end_job_run(&p, &failed).unwrap();
    reconcile_running_runs(&p).unwrap();

    let cut = interrupted_jobs(&p).unwrap();

    assert_eq!(cut, ["pipeline.markers"]);
}

#[test]
fn a_run_the_server_stopped_is_cut_short_and_one_a_person_cancelled_is_not() {
    let p = pool();
    let stopped = RunEnd {
        error: Some(INTERRUPTED),
        ..RunEnd::new(start("l1"), "cancelled", 2)
    };
    let let_go = RunStart {
        key: "pipeline.chapters",
        ..start("h1")
    };
    end_job_run(&p, &stopped).unwrap();
    end_job_run(&p, &RunEnd::new(let_go, "cancelled", 2)).unwrap();

    let cut = interrupted_jobs(&p).unwrap();

    assert_eq!(cut, ["cache.cleanup"]);
}

#[test]
fn the_last_run_is_the_newest_and_a_job_that_never_ran_has_none() {
    let p = pool();
    insert_job_run(&p, "r1", "library.scan", "manual", 10).unwrap();
    insert_job_run(&p, "r2", "library.scan", "schedule", 20).unwrap();

    let latest = latest_job_runs(&p).unwrap();

    assert_eq!(latest["library.scan"].id, "r2");
    assert!(!latest.contains_key("library.never-ran"));
}

fn busy() -> anyhow::Error {
    rusqlite::Error::SqliteFailure(rusqlite::ffi::Error::new(rusqlite::ffi::SQLITE_BUSY), None)
        .into()
}

#[test]
fn a_busy_write_is_tried_again_until_it_lands() {
    let mut attempts = 0;

    let result = retry_busy(&[0, 0, 0], || {
        attempts += 1;
        if attempts < 3 {
            Err(busy())
        } else {
            Ok(attempts)
        }
    });

    assert_eq!(result.unwrap(), 3);
}

#[test]
fn a_write_still_busy_after_every_delay_returns_its_error() {
    let mut attempts = 0;

    let result: anyhow::Result<()> = retry_busy(&[0, 0], || {
        attempts += 1;
        Err(busy())
    });

    assert!(is_busy(&result.unwrap_err()));
    assert_eq!(attempts, 3);
}

#[test]
fn any_other_failure_is_returned_at_once() {
    let mut attempts = 0;

    let result: anyhow::Result<()> = retry_busy(&[0, 0], || {
        attempts += 1;
        Err(anyhow::anyhow!("disk full"))
    });

    assert!(result.is_err());
    assert_eq!(attempts, 1);
}

#[test]
fn pruning_keeps_the_newest_runs_of_a_job_and_drops_the_logs_of_the_rest() {
    let p = pool();
    run_with_a_log(&p, "old", "library.scan", 1);
    run_with_a_log(&p, "mid", "library.scan", 2);
    run_with_a_log(&p, "new", "library.scan", 3);
    run_with_a_log(&p, "other", "cache.cleanup", 0);

    prune_job_runs(&p, "library.scan", 2).unwrap();

    let kept: Vec<String> = list_job_runs(&p, "library.scan", 10)
        .unwrap()
        .into_iter()
        .map(|r| r.id)
        .collect();
    assert_eq!(kept, ["new", "mid"]);
    assert_eq!(logged_runs(&p), ["mid", "new", "other"]);
    assert_eq!(latest_job_runs(&p).unwrap()["cache.cleanup"].id, "other");
}

#[test]
fn an_end_whose_start_was_lost_still_lands_its_row_and_its_last_lines() {
    let p = pool();
    let logs = [line(2, "done")];
    let journal = RunJournal {
        progress: Some((1, 1)),
        logs: &logs,
    };

    end_job_run(&p, &ended(start("r1"), journal, None)).unwrap();

    let run = last_one(&p, "r1");
    assert_eq!(run.status, "success");
    assert_eq!(run.progress_done, Some(1));
    assert_eq!(messages(&p, "r1"), ["done"]);
}

#[test]
fn an_end_due_a_prune_keeps_the_bound_and_one_that_is_not_keeps_every_run() {
    let p = pool();
    for (id, started) in [("r1", 1), ("r2", 2), ("r3", 3)] {
        run_with_a_log(&p, id, "cache.cleanup", started);
    }
    let r4 = RunStart {
        started_ms: 4,
        ..start("r4")
    };
    let r5 = RunStart {
        started_ms: 5,
        ..start("r5")
    };

    end_job_run(&p, &ended(r4, RunJournal::default(), None)).unwrap();
    let before_the_prune = list_job_runs(&p, "cache.cleanup", 10).unwrap().len();
    end_job_run(&p, &ended(r5, RunJournal::default(), Some(2))).unwrap();

    assert_eq!(before_the_prune, 4);
    let kept: Vec<String> = list_job_runs(&p, "cache.cleanup", 10)
        .unwrap()
        .into_iter()
        .map(|r| r.id)
        .collect();
    assert_eq!(kept, ["r5", "r4"]);
    assert!(logged_runs(&p).is_empty());
}

#[test]
fn a_saved_schedule_replaces_the_one_its_job_had() {
    let p = pool();
    upsert_job_schedule(&p, "cache.cleanup", Some("0 3 * * *"), true).unwrap();
    upsert_job_schedule(&p, "library.scan", Some("0 5 * * *"), true).unwrap();

    upsert_job_schedule(&p, "cache.cleanup", None, false).unwrap();

    let mut saved = list_job_schedules(&p).unwrap();
    saved.sort();
    assert_eq!(
        saved,
        [
            ("cache.cleanup".to_string(), None, false),
            ("library.scan".to_string(), Some("0 5 * * *".into()), true),
        ]
    );
}

fn run_that_ended(p: &Pool, id: &str, started_ms: i64, outcome: (&str, Option<&str>)) {
    insert_job_run(p, id, "cache.cleanup", "schedule", started_ms).unwrap();
    p.execute(
        "UPDATE job_runs SET status = ?2, error = ?3 WHERE id = ?1",
        params![id, outcome.0, outcome.1],
    )
    .unwrap();
}

#[test]
fn a_run_follows_a_failure_only_when_the_run_before_it_failed() {
    let p = pool();
    run_that_ended(&p, "r1", 1, ("success", None));
    run_that_ended(&p, "r2", 2, ("failed", Some("disk full")));
    insert_job_run(&p, "r3", "cache.cleanup", "schedule", 3).unwrap();

    assert!(previous_run_failed(&p, "cache.cleanup", "r3").unwrap());
    assert!(!previous_run_failed(&p, "cache.cleanup", "r2").unwrap());
    assert!(!previous_run_failed(&p, "library.scan", "r3").unwrap());
}

#[test]
fn a_run_a_restart_cut_short_does_not_count_as_a_failure_before() {
    let p = pool();
    run_that_ended(&p, "r1", 1, ("failed", Some(INTERRUPTED)));
    insert_job_run(&p, "r2", "cache.cleanup", "schedule", 2).unwrap();

    assert!(!previous_run_failed(&p, "cache.cleanup", "r2").unwrap());
}
