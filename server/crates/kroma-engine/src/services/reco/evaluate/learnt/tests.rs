use super::*;
use crate::db::{Asked, TitleFacts, Viewing, ViewingEvent};
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::replay;
use crate::services::sections::VectorCache;

const DAY: i64 = 86_400;

fn library() -> Vec<TitleFacts> {
    (0..60)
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
