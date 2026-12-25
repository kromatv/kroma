use chrono::{DateTime, Duration, NaiveDateTime, Utc};

use super::layout::read_as;
use super::published_at;
use crate::filters::tests::{f, run};

#[track_caller]
fn parses(value: &str, layout: &str, expected: &str) {
    let out = run(value, &[f("dateparse", &[layout])]);

    assert_eq!(out, format!("{expected}+00:00"), "{value} as {layout}");
}

#[test]
fn a_date_is_read_in_the_net_layout_its_definition_gives() {
    parses(
        "21 Mar 24 09:05:00",
        "dd MMM yy HH:mm:ss",
        "2024-03-21T09:05:00",
    );
    parses("5.3.2024  7:08", "d.M.yyyy  HH:mm", "2024-03-05T07:08:00");
    parses(
        "2024-03-0509:10:11",
        "yyyy-MM-ddHH:mm:ss",
        "2024-03-05T09:10:11",
    );
    parses(
        "Tuesday 05 March 2024",
        "dddd dd MMMM yyyy",
        "2024-03-05T00:00:00",
    );
    parses(
        "Mar 5 2024 02:30 PM",
        "MMM d yyyy hh:mm tt",
        "2024-03-05T14:30:00",
    );
    parses(
        "Mar 5, 2024, 3 PM",
        "MMM d, yyyy, h tt",
        "2024-03-05T15:00:00",
    );
}

#[test]
fn a_date_with_an_offset_is_moved_to_utc() {
    parses(
        "05.03.2024 01:30 +03:00",
        "dd.MM.yyyy HH:mm zzz",
        "2024-03-04T22:30:00",
    );
    parses(
        "Tue, 05 Mar 2024 10:00:00 -0500",
        "ddd, dd MMM yyyy HH:mm:ss zzz",
        "2024-03-05T15:00:00",
    );
}

#[test]
fn a_date_its_layout_does_not_fit_is_read_as_a_common_one() {
    parses("2024-03-05 10:00:00", "MM/dd/yyyy", "2024-03-05T10:00:00");
    parses(
        "2024-03-05 10:00:00 +02:00",
        "yyyy-MM-dd HH:mm zzz",
        "2024-03-05T08:00:00",
    );
}

#[test]
fn the_offset_a_definition_adds_to_a_json_date_replaces_the_one_it_has() {
    let layout = "MM/dd/yyyy HH:mm:ss zzz";

    parses(
        "2024-03-05T10:00:00.000000Z +00:00",
        layout,
        "2024-03-05T10:00:00",
    );
    parses("2024-03-05T10:00:00Z -03:00", layout, "2024-03-05T13:00:00");
}

#[test]
fn a_date_without_its_year_is_the_last_one_that_was() {
    let in_three_days = Utc::now() + Duration::days(3);
    let value = in_three_days.format("%d/%m %H:%M").to_string();

    let out = run(&value, &[f("dateparse", &["dd/MM HH:mm"])]);

    let read = DateTime::parse_from_rfc3339(&out).unwrap();
    let ago = Utc::now().signed_duration_since(read);
    assert!((360..=364).contains(&ago.num_days()), "{out}");
}

fn at(moment: &str) -> NaiveDateTime {
    moment.parse().unwrap()
}

#[test]
fn a_day_the_tracker_has_already_reached_is_of_this_year() {
    let now = at("2024-03-05T23:00:00");
    let read = |value| read_as(value, "dd/MM HH:mm", now);

    assert_eq!(read("06/03 01:00"), Some(at("2024-03-06T01:00:00")));
    assert_eq!(read("07/03 01:00"), Some(at("2023-03-07T01:00:00")));
}

#[test]
fn a_month_without_its_day_is_no_date() {
    let now = at("2024-03-05T23:00:00");

    assert_eq!(read_as("March 2024", "MMMM yyyy", now), None);
}

#[test]
fn a_time_alone_is_today() {
    let out = run("14:30", &[f("dateparse", &["HH:mm"])]);

    assert_eq!(
        out,
        Utc::now().format("%Y-%m-%dT14:30:00+00:00").to_string()
    );
}

#[test]
fn what_is_not_a_date_is_left_as_it_was() {
    assert_eq!(run("whenever", &[f("timeago", &[])]), "whenever");
    assert_eq!(
        run("pas une date", &[f("dateparse", &["dd января yyyy"])]),
        "pas une date"
    );
}

#[test]
fn a_feed_date_is_read_without_a_layout() {
    let feed = run("Tue, 30 Jun 2026 11:19:47 +0000", &[f("reltime", &[])]);
    let offset = run("2026-06-30T11:19:47+02:00", &[f("timeago", &[])]);

    assert_eq!(feed, "2026-06-30T11:19:47+00:00");
    assert_eq!(offset, "2026-06-30T09:19:47+00:00");
}

#[test]
fn a_release_is_dated_from_whatever_its_field_holds() {
    let dated = |value: &str| published_at(value).unwrap_or_default();

    assert_eq!(dated("1709632800"), "2024-03-05T10:00:00+00:00");
    assert_eq!(dated("2024-03-05"), "2024-03-05T00:00:00+00:00");
    assert_eq!(
        dated("05-03-2024 10:00 +01:00"),
        "2024-03-05T09:00:00+00:00"
    );
    assert!(DateTime::parse_from_rfc3339(&dated("3 days ago")).is_ok());
}

#[test]
fn a_release_with_no_date_to_read_has_none() {
    assert_eq!(published_at("now"), None);
    assert_eq!(published_at("whenever"), None);
    assert_eq!(published_at("12"), None);
}
