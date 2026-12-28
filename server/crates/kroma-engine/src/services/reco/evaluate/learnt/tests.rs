use super::*;
use crate::db::{Asked, TitleFacts, Viewing, ViewingEvent};
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::replay;
use crate::services::sections::VectorCache;

const DAY: i64 = 86_400;

fn library() -> Vec<TitleFacts> {
    (0..60)
        .rev()
        .map(|n| TitleFacts {
            tmdb_id: Some(n),
            rating: Some(if n < 12 { 2.0 } else { 9.0 }),
            ..film(&format!("f{n:02}"), &[], &[], "")
        })
        .collect()
}

fn finished(title: &str, day: i64) -> ViewingEvent {
    ViewingEvent {
        user_id: "ana".into(),
        title: title.into(),
        item: title.into(),
        at: day * DAY,
        what: Viewing::Progress {
            finished: true,
            ratio: 1.0,
        },
    }
}

fn told(titles: u64, go_on: impl FnMut() -> bool) -> Vec<String> {
    contest(titles, go_on).lines()
}

fn contest(titles: u64, go_on: impl FnMut() -> bool) -> Contest {
    let (library, vectors) = (library(), VectorCache::new());
    let events: Vec<ViewingEvent> = (0..titles)
        .map(|n| finished(&format!("f{n:02}"), 100 + n as i64))
        .collect();
    let asked: Vec<Asked> = (0..titles)
        .map(|n| Asked {
            user_id: "ana".into(),
            show: false,
            tmdb_id: n,
            at: 0,
        })
        .collect();
    let past = Replay {
        library: &library,
        events: &events,
        asked: &asked,
        shown: &[],
        vectors: &vectors,
    };
    past.learnt(&replay::targets(&events, 0), go_on)
}

#[test]
fn a_household_that_takes_the_worst_rated_titles_it_asked_for_is_understood_where_the_home_is_not()
{
    let lines = told(12, || true);

    assert_eq!(lines.len(), 2 + 2 * HOLDS.len() + 1);
    assert!(lines[0].contains("the last 9 of 12 titles"), "{}", lines[0]);
    assert!(
        lines[1].starts_with("the home over the same titles: For You held 0.0% of them, mean"),
        "{}",
        lines[1]
    );
    for learnt in &lines[2..8] {
        assert!(learnt.contains("held 100.0% of them (+100.0 points against the home, 9 titles placed higher and 0 lower)"), "{learnt}");
    }
    assert!(
        lines[2].starts_with("learnt for the household, held as firmly as 8 choices:"),
        "{}",
        lines[2]
    );
    assert!(
        lines[7].starts_with("learnt for each viewer, held as firmly as 128 choices:"),
        "{}",
        lines[7]
    );
    assert!(
        lines[8].contains("asked for by the viewer +"),
        "{}",
        lines[8]
    );
}

#[test]
fn one_title_teaches_nothing_and_says_nothing() {
    assert!(told(1, || true).is_empty());
}

#[test]
fn a_replay_ended_early_tells_of_the_titles_it_got_to() {
    let mut left = 6;

    let lines = told(12, || {
        left -= 1;
        left > 0
    });

    assert!(lines[0].contains("the last 3 of 6 titles"), "{}", lines[0]);
}

#[test]
fn the_best_of_what_was_learnt_wins_once_it_was_judged_on_thirty_titles() {
    let (few, enough) = (contest(39, || true), contest(40, || true));

    let (name, model) = enough.winner().unwrap();

    assert!(few.winner().is_none());
    assert!(name.starts_with("learnt for "), "{name}");
    let strongest = model.lessons()[0];
    assert_eq!(strongest.signal, "rating");
    assert!(strongest.learnt < 0.0, "{strongest:?}");
}

#[test]
fn a_tie_with_the_home_or_a_lead_chance_would_explain_leaves_the_home_as_it_is() {
    let placed = |places: &[usize], hits| Score {
        replays: places.len(),
        hits,
        places: places.to_vec(),
        ..Score::default()
    };
    let held = |home: &[usize], learnt: &[usize], hits| Contest {
        home: (VARIANTS[0], placed(home, 10)),
        contenders: vec![Contender {
            hold: 8.0,
            each: false,
            model: None,
            score: placed(learnt, hits),
        }],
        choices: Vec::new(),
        library: 100,
    };
    let tenth = [9; 40];
    let wild: Vec<usize> = (0..40).map(|n| if n % 5 < 3 { 4 } else { 24 }).collect();

    let won = |learnt: &[usize], hits| held(&tenth, learnt, hits).winner().is_some();

    assert!(won(&[4; 40], 10));
    assert!(!won(&tenth, 10));
    assert!(!won(&[4; 40], 9));
    assert!(!won(&wild, 10));
}

#[test]
fn of_two_rankings_that_beat_the_home_the_one_that_beats_it_by_more_wins() {
    let placed = |place: usize| Score {
        replays: 40,
        places: vec![place; 40],
        ..Score::default()
    };
    let contenders = [(8.0, 4), (32.0, 1), (128.0, 6)].map(|(hold, place)| Contender {
        hold,
        each: false,
        model: None,
        score: placed(place),
    });
    let contest = Contest {
        home: (VARIANTS[0], placed(9)),
        contenders: contenders.into(),
        choices: Vec::new(),
        library: 100,
    };

    let (name, _) = contest.winner().unwrap();

    assert_eq!(
        name,
        "learnt for the household, held as firmly as 32 choices"
    );
}

#[test]
fn a_ranking_judged_for_the_household_is_learnt_without_what_each_viewer_taught() {
    let contest = contest(12, || true);

    let [alike, each] = [0, 1].map(|n| contest.contenders[n].learnt(&contest.choices));

    assert_eq!(alike, each.for_all_alike());
    assert_ne!(alike, each);
}
