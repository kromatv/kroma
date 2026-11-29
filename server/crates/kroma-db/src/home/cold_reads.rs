use rusqlite::types::Null;

use super::activity::STAMP;
use super::engagement::{HOUSEHOLD_PLAYS, PLAYS};
use super::fresh::{FED_SINCE, FIRST_ARRIVED};
use super::test_support::seeded;
use super::NEWEST_TITLES;
use crate::media::{PRESENT_TITLES, SHOWS_COUNTED_SELECT};

fn rows_read(sql: &str) -> Vec<String> {
    let pool = seeded();
    let conn = pool.get().unwrap();
    conn.execute_batch("ANALYZE").unwrap();
    let mut stmt = conn.prepare(&format!("EXPLAIN QUERY PLAN {sql}")).unwrap();
    let unbound = std::iter::repeat_n(Null, stmt.parameter_count());
    let steps: Vec<String> = stmt
        .query_map(rusqlite::params_from_iter(unbound), |r| r.get(3))
        .unwrap()
        .map(Result::unwrap)
        .collect();
    steps.iter().filter_map(|step| row_read(step)).collect()
}

fn row_read(step: &str) -> Option<String> {
    let read = step
        .strip_prefix("SCAN ")
        .or_else(|| step.strip_prefix("SEARCH "))?;
    if read.contains("COVERING INDEX") || read == "CONSTANT ROW" {
        return None;
    }
    read.split(' ').next().map(str::to_string)
}

#[test]
fn the_homes_counts_orders_and_folds_read_no_title_play_or_watched_row() {
    for sql in [
        PRESENT_TITLES,
        NEWEST_TITLES,
        FED_SINCE,
        FIRST_ARRIVED,
        PLAYS,
        HOUSEHOLD_PLAYS,
    ] {
        assert_eq!(rows_read(sql), Vec::<String>::new(), "{sql}");
    }
}

#[test]
fn a_shows_seasons_and_episodes_are_counted_without_reading_an_episode() {
    assert_eq!(rows_read(SHOWS_COUNTED_SELECT), ["s"]);
}

#[test]
fn the_activity_stamp_reads_no_row_but_the_viewers_taste() {
    assert_eq!(rows_read(STAMP), ["user_taste"]);
}
