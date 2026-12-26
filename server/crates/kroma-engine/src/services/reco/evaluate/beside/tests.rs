use super::*;
use crate::db::{TitleFacts, Viewing, ViewingEvent};
use crate::services::reco::catalog::test_support::{film, series};
use crate::services::reco::genre::{ADVENTURE, COMEDY};
use crate::services::sections::VectorCache;

fn facts() -> Vec<TitleFacts> {
    let part = |id: &str, year| TitleFacts {
        collection: Some(1),
        year: Some(year),
        ..film(id, &[ADVENTURE], &[id], "")
    };
    let mut facts = vec![
        part("fellowship", 2001),
        part("towers", 2002),
        part("king", 2003),
        series("show", &[COMEDY]),
    ];
    facts.extend((0..40).map(|n| film(&format!("trip{n:02}"), &[ADVENTURE], &[], "")));
    facts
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

fn replay(events: &[ViewingEvent]) -> Vec<(Rail, Found)> {
    replay_in(&facts(), events)
}

fn replay_in(facts: &[TitleFacts], events: &[ViewingEvent]) -> Vec<(Rail, Found)> {
    let vectors = VectorCache::new();
    let past = Replay {
        library: facts,
        events,
        asked: &[],
        shown: &[],
        vectors: &vectors,
    };
    past.rails(&replay::targets(events, 0), RAILS.into_iter())
}

fn found<'f>(replayed: &'f [(Rail, Found)], name: &str) -> &'f Found {
    &replayed
        .iter()
        .find(|(rail, _)| rail.name == name)
        .unwrap()
        .1
}

#[test]
fn the_next_part_of_a_saga_is_found_first_only_where_the_saga_leads() {
    let replayed = replay(&[
        finished("fellowship", 100),
        finished("towers", 101),
        finished("king", 110),
    ]);

    let (today, without) = (
        found(&replayed, "as offered"),
        found(&replayed, "without its saga leading"),
    );
    assert_eq!((today.pairs, today.first, today.hits), (2, 2, 2));
    assert_eq!((without.pairs, without.first), (2, 0));
}

#[test]
fn a_pair_is_two_films_finished_within_two_weeks() {
    let far = replay(&[finished("fellowship", 100), finished("towers", 115)]);
    let near = replay(&[finished("fellowship", 100), finished("towers", 114)]);
    let with_a_show = replay(&[
        finished("show", 100),
        finished("towers", 101),
        finished("show", 102),
    ]);

    let pairs = |replayed: &[(Rail, Found)]| found(replayed, "as offered").pairs;
    assert_eq!((pairs(&far), pairs(&near), pairs(&with_a_show)), (0, 1, 0));
}

#[test]
fn a_film_the_viewer_had_already_seen_is_not_in_the_way() {
    let replayed = replay(&[
        finished("towers", 50),
        finished("fellowship", 100),
        finished("king", 101),
    ]);

    assert_eq!(found(&replayed, "as offered").first, 1);
}

#[test]
fn a_series_made_of_the_same_things_is_not_in_the_way() {
    let library = [
        film("start", &[COMEDY], &["Bill Murray"], ""),
        film("next", &[COMEDY], &[], ""),
        film("other", &[ADVENTURE], &[], ""),
        TitleFacts {
            cast: vec!["Bill Murray".into()],
            ..series("kin", &[COMEDY])
        },
    ];

    let replayed = replay_in(&library, &[finished("start", 100), finished("next", 101)]);

    assert_eq!(found(&replayed, "as offered").first, 1);
}

#[test]
fn the_report_says_how_many_pairs_it_read_then_gives_each_rail_a_line() {
    let (facts, vectors) = (facts(), VectorCache::new());
    let events = [finished("fellowship", 100), finished("towers", 101)];
    let past = Replay {
        library: &facts,
        events: &events,
        asked: &[],
        shown: &[],
        vectors: &vectors,
    };

    let lines = past.beside(&replay::targets(&events, 0), None);

    assert_eq!(lines.len(), 1 + RAILS.len());
    assert_eq!(
        lines[0],
        "1 films finished within 14 days of another, looked for beside it."
    );
    assert_eq!(
        lines[1],
        "beside a film, as offered: the next one came first 100.0% of the time and in the first 20 100.0%, mean reciprocal rank 1.000"
    );
}

#[test]
fn what_the_lists_taught_is_tried_as_one_more_rail() {
    let (mut facts, vectors) = (facts(), VectorCache::new());
    for (film, listed) in [(4, 5), (5, 4)] {
        facts[film].tmdb_id = Some(film as u64);
        facts[film].also_liked = vec![listed];
    }
    let events = [finished("fellowship", 100), finished("towers", 101)];
    let past = Replay {
        library: &facts,
        events: &events,
        asked: &[],
        shown: &[],
        vectors: &vectors,
    };

    let lines = past.beside(&replay::targets(&events, 0), past.taught().as_ref());

    assert_eq!(lines.len(), 2 + RAILS.len());
    assert!(
        lines
            .last()
            .unwrap()
            .starts_with("beside a film, as TMDB's lists taught: the next one came first 100.0%"),
        "{lines:?}"
    );
}

#[test]
fn a_tie_counting_twice_leaves_the_others_as_they_are() {
    let doubled = twice(Tie::Themes).ties;

    assert_eq!(doubled[Tie::Themes as usize], 52.0);
    assert_eq!(doubled[Tie::Genres as usize], 4.6);
}

#[test]
fn a_rail_without_a_tie_leaves_that_one_out_and_keeps_the_others() {
    let named = |name: &str| RAILS.iter().find(|rail| rail.name == name).unwrap();

    let without = named("without themes").nearness;

    assert_eq!(without, Nearness::RAIL.with(Tie::Themes, 0.0));
    assert_ne!(without, named("as offered").nearness);
}

#[test]
fn nothing_is_said_when_no_two_films_follow_each_other() {
    let (facts, vectors) = (facts(), VectorCache::new());
    let events = [finished("fellowship", 100)];
    let past = Replay {
        library: &facts,
        events: &events,
        asked: &[],
        shown: &[],
        vectors: &vectors,
    };

    assert!(past.beside(&replay::targets(&events, 0), None).is_empty());
}

#[test]
fn a_film_that_arrived_later_is_not_in_the_way() {
    let mut library = facts();
    library[1].added_at = 200 * DAY;

    let replayed = replay_in(
        &library,
        &[finished("fellowship", 100), finished("king", 101)],
    );

    assert_eq!(found(&replayed, "as offered").first, 1);
}

#[test]
fn a_film_left_midway_starts_no_pair() {
    let left = ViewingEvent {
        what: Viewing::Progress {
            finished: false,
            ratio: 0.3,
        },
        ..finished("fellowship", 100)
    };

    let replayed = replay(&[left, finished("towers", 101)]);

    assert_eq!(found(&replayed, "as offered").pairs, 0);
}
