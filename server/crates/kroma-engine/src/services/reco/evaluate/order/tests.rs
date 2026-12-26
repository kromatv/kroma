use super::*;
use crate::db::{self, Viewing, ViewingEvent};
use crate::services::reco::genre::{COMEDY, HORROR};
use crate::services::reco::replay;
use crate::test_support::{seed_library, seed_movie, test_state};

const DAY: i64 = 86_400;

fn found(viewer: &str, holds: usize) -> Found {
    let kinds = [
        "because",
        "genre",
        "person",
        "recent",
        "spotlight",
        "acclaimed",
    ];
    let rows = kinds.iter().enumerate();
    Found {
        viewer: viewer.into(),
        rows: rows
            .map(|(slot, kind)| (kind.to_string(), slot == holds))
            .collect(),
    }
}

fn contest(pages: usize, holds: usize) -> OrderContest {
    let mut contest = OrderContest::new();
    contest.found = vec![found("ana", holds); 20];
    contest.relearn();
    for _ in 0..pages {
        contest.found.push(found("ana", holds));
        contest.judge(0);
    }
    contest
}

#[test]
fn an_order_that_puts_what_was_finished_higher_wins_once_it_was_judged_on_thirty_homes() {
    let (few, enough) = (contest(29, 5), contest(30, 5));

    let (name, order) = enough.winner().unwrap();

    assert!(few.winner().is_none());
    assert!(name.starts_with("learnt for "), "{name}");
    let rows = order.arrange(("ana", 0), vec!["because", "genre", "acclaimed"], |row| row);
    assert_eq!(rows[0], "acclaimed");
}

#[test]
fn an_order_that_changes_nothing_leaves_the_one_written_by_hand() {
    assert!(contest(40, 0).winner().is_none());
}

#[test]
fn a_home_whose_rows_did_not_hold_the_title_judges_nothing() {
    let mut contest = contest(0, 5);

    contest.found.push(found("ana", 99));
    contest.judge(0);

    assert!(contest.lines().is_empty());
}

#[test]
fn the_lines_say_how_high_the_row_stood_in_each_order_and_what_each_kind_held() {
    let lines = contest(4, 5).lines();

    assert!(
        lines[0].starts_with("The rows of the home, over the 4 of 24 homes")
            && lines[0].contains("place 6.0 and among the first 3 for 0.0% of them"),
        "{}",
        lines[0]
    );
    assert_eq!(
        lines[1],
        "Rows learnt for the household, held as firmly as 8 choices: that row stood at place 1.0 and among the first 3 for 100.0% of them, 4 higher and 0 lower."
    );
    assert!(
        lines
            .last()
            .unwrap()
            .contains(": acclaimed 24 of 24, because 0 of 24"),
        "{lines:?}"
    );
}

#[test]
fn a_learnt_order_that_puts_the_title_lower_is_told_as_lower() {
    let mut contest = contest(0, 5);

    contest.found.push(found("ana", 3));
    contest.judge(0);

    let lines = contest.lines();
    assert!(
        lines[0].contains("place 4.0 and among the first 3 for 0.0% of them"),
        "{}",
        lines[0]
    );
    assert!(
        lines[1].contains("place 5.0") && lines[1].ends_with("0 higher and 1 lower."),
        "{}",
        lines[1]
    );
}

#[test]
fn a_viewer_has_an_order_of_their_own_only_in_the_contenders_learnt_for_each() {
    let mut contest = contest(0, 5);
    contest.found.extend(vec![found("bob", 4); 15]);

    contest.relearn();

    let first = |contender: &Contender| {
        let rows = vec!["because", "spotlight", "acclaimed"];
        contender.order.arrange(("bob", 0), rows, |row| row)[0]
    };
    let whom: Vec<(bool, &str)> = contest.contenders[..2]
        .iter()
        .map(|contender| (contender.each, first(contender)))
        .collect();
    assert_eq!(whom, [(false, "acclaimed"), (true, "spotlight")]);
}

#[test]
fn a_row_held_the_title_only_when_it_is_among_its_own() {
    let row = |kind: &str, titles: [&str; 2]| (kind.to_string(), titles.map(String::from).to_vec());
    let events = [finished("b", 0)];

    let found = Found::of(
        vec![row("genre", ["a", "b"]), row("recent", ["c", "d"])],
        &replay::targets(&events, 0)[0],
    );

    let held: Vec<bool> = found.rows.iter().map(|(_, held)| *held).collect();
    assert_eq!((found.viewer.as_str(), held), ("ana", vec![true, false]));
}

fn finished(id: &str, day: i64) -> ViewingEvent {
    ViewingEvent {
        user_id: "ana".into(),
        title: id.into(),
        item: id.into(),
        at: 1_700_000_000 + day * DAY,
        what: Viewing::Progress {
            finished: true,
            ratio: 1.0,
        },
    }
}

fn films(state: &SharedState) -> Vec<String> {
    seed_library(state, "lib", "movies");
    let ids: Vec<String> = (0..60).map(|n| format!("f{n:02}")).collect();
    for (n, id) in ids.iter().enumerate() {
        let genre = if n % 2 == 0 { COMEDY } else { HORROR };
        seed_movie(state, id);
        state.sql(&format!(
            "UPDATE items SET added_at = '2020-01-01T00:00:00Z', metadata = json('{{\"tmdbId\":{n},\"tmdbUrl\":\"x\",\"tmdbGenreIds\":[{genre}],\"rating\":7}}') WHERE id = '{id}'"
        ));
    }
    ids
}

fn comedies_finished(films: &[String]) -> Vec<ViewingEvent> {
    let comedies = films.iter().step_by(2).take(12).enumerate();
    comedies
        .map(|(turn, id)| finished(id, turn as i64))
        .collect()
}

fn ordered(go_on: impl FnMut() -> bool) -> OrderContest {
    let state = test_state();
    let events = comedies_finished(&films(&state));
    let library = db::title_facts(&state.db).unwrap();
    let replay = Replay {
        library: &library,
        events: &events,
        asked: &[],
        shown: &[],
        vectors: &state.vectors,
    };
    replay.ordered(&state, &replay::targets(&events, 0), go_on)
}

#[test]
fn the_home_behind_each_title_is_laid_as_it_stood_that_day() {
    let contest = ordered(|| true);

    let kinds = |turn: usize| -> Vec<&str> {
        let rows = contest.found[turn].rows.iter();
        rows.map(|(kind, _)| kind.as_str()).collect()
    };
    let (first, last) = (kinds(0), kinds(11));
    assert_eq!(contest.found.len(), 12);
    assert!(!first.contains(&"because"), "{first:?}");
    assert!(
        last.contains(&"because") && last.contains(&"recent"),
        "{last:?}"
    );
    assert!(
        !last
            .iter()
            .any(|kind| ["hero", "for-you", "trending"].contains(kind)),
        "{last:?}"
    );
}

#[test]
fn the_first_quarter_of_the_homes_teaches_and_the_rest_judges_what_was_learnt_before_it() {
    let contest = ordered(|| true);

    let held: Vec<bool> = contest
        .found
        .iter()
        .map(|page| page.rows.iter().any(|(_, held)| *held))
        .collect();
    let judged = held[3..].iter().filter(|held| **held).count();
    assert!(held[..3].contains(&true) && judged > 0, "{held:?}");
    assert_eq!(contest.by_hand.replays, judged);
    assert_ne!(contest.contenders[0].order, RowOrder::default());
}

#[test]
fn a_job_called_off_lays_no_other_home() {
    assert_eq!(ordered(|| false).found.len(), 1);
}
