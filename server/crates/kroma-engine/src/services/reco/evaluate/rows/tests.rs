use super::*;
use crate::db::{PageShown, RowHead, Viewing};

fn row(user: &str, (day, slot): (i64, usize), (section, titles): (&str, &[&str])) -> RowShown {
    RowShown {
        on: PageShown {
            user_id: user.into(),
            page: "home".into(),
            day,
        },
        slot,
        row: RowHead {
            section: section.into(),
            titles: titles.iter().map(ToString::to_string).collect(),
        },
    }
}

fn played(user: &str, title: &str, day: i64) -> ViewingEvent {
    ViewingEvent {
        user_id: user.into(),
        title: title.into(),
        item: title.into(),
        at: day * DAY + 5,
        what: Viewing::Play,
    }
}

#[test]
fn a_play_counts_for_the_rows_that_held_the_title_that_day_and_is_shared_between_them() {
    let shown = [
        row("ana", (10, 0), ("for-you", &["dune", "heat"])),
        row("ana", (10, 5), ("genre:35", &["airplane"])),
        row("ana", (10, 5), ("genre:27", &["heat"])),
        row("ana", (11, 0), ("for-you", &["dune"])),
        row("bob", (10, 5), ("trending", &["heat"])),
    ];
    let saved = ViewingEvent {
        what: Viewing::Saved,
        ..played("ana", "airplane", 10)
    };
    let events = [played("ana", "heat", 10), saved, played("ana", "dune", 12)];

    let line = RowsTaken::of(&shown, &events).line();

    assert_eq!(
        line,
        "Titles first played the day a row showed them, beside what its place would bring, over 3 pages: \
         genre 0.5 for 0.5 (shown 2, place 6), trending 0.0 for 0.0 (shown 1, place 6), \
         for-you 0.5 for 1.0 (shown 2, place 1)."
    );
}

#[test]
fn a_row_is_held_to_what_its_place_brings_the_others_of_the_same_viewer() {
    let shown = [
        row("ana", (10, 0), ("because:x", &["a", "b"])),
        row("ana", (10, 5), ("genre:35", &["c"])),
        row("bob", (10, 0), ("because:x", &["a"])),
    ];
    let events = [
        played("ana", "a", 10),
        played("ana", "b", 10),
        played("ana", "c", 10),
    ];

    let taken = RowsTaken::of(&shown, &events).household();

    let told = |kind: &str| (taken[kind].plays, taken[kind].hoped);
    assert_eq!(told("because"), (2.0, 2.0));
    assert_eq!(told("genre"), (1.0, 1.0));
}

#[test]
fn a_title_the_viewer_was_already_on_says_nothing_of_the_row_that_shows_it() {
    let days = [10, 11, 42, 72];
    let shown = days.map(|day| row("ana", (day, 0), ("trending", &["lost"])));
    let events = days.map(|day| played("ana", "lost", day));

    let taken = RowsTaken::of(&shown, &events).household();

    assert_eq!(taken["trending"].plays, 2.0);
}

#[test]
fn with_no_page_noted_the_line_says_so() {
    let line = RowsTaken::of(&[], &[]).line();

    assert!(line.starts_with("No page was noted yet"), "{line}");
}
