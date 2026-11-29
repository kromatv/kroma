use super::*;

const TODAY: i64 = 20_000;
const NOW: i64 = TODAY * DAY + 3_600;

fn shown(user: &str, title: &str, days_ago: i64) -> ForYouShown {
    ForYouShown {
        user_id: user.into(),
        title_id: title.into(),
        day: TODAY - days_ago,
    }
}

fn played(user: &str, title: &str, days_ago: i64) -> ViewingEvent {
    ViewingEvent {
        user_id: user.into(),
        title: title.into(),
        item: title.into(),
        at: (TODAY - days_ago) * DAY + 7_200,
        what: Viewing::Play,
    }
}

#[test]
fn a_title_counts_once_from_the_first_day_it_was_shown() {
    let rows = [shown("ann", "dune", 20), shown("ann", "dune", 10), shown("bob", "dune", 3)];
    let events = [played("ann", "dune", 15)];

    let uptake = Uptake::of(&rows, &events, NOW);

    assert_eq!(uptake, Uptake { shown: 2, viewers: 2, judged: 1, played: 1 });
}

#[test]
fn a_play_after_the_week_a_save_and_a_play_before_it_was_shown_are_not_uptake() {
    let rows = [shown("ann", "late", 30), shown("ann", "saved", 30), shown("ann", "before", 30)];
    let mut saved = played("ann", "saved", 29);
    saved.what = Viewing::Saved;
    let events = [played("ann", "late", 20), saved, played("ann", "before", 31)];

    let uptake = Uptake::of(&rows, &events, NOW);

    assert_eq!((uptake.judged, uptake.played), (3, 0));
}

#[test]
fn the_line_says_when_nothing_was_noted_or_judged_yet() {
    let nothing = Uptake::default().line();
    let fresh = Uptake::of(&[shown("ann", "dune", 2)], &[], NOW).line();
    let judged = Uptake { shown: 40, viewers: 3, judged: 20, played: 5 }.line();

    assert!(nothing.contains("nothing it showed yet"));
    assert!(fresh.contains("none was first shown more than a week ago yet"));
    assert_eq!(
        judged,
        "For You showed 40 titles to 3 viewers; of the 20 first shown more than a week ago, 5 (25.0%) were played within that week."
    );
}
