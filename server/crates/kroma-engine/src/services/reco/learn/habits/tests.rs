use super::*;
use crate::db::TitleFacts;
use crate::model::Reaction;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::{COMEDY, HORROR};

const NOW: i64 = 20_000 * DAY + 20 * HOUR;

fn finished(at: i64) -> Engagement {
    Engagement {
        started: 1,
        finished: 1,
        last_at: at,
        ..Engagement::default()
    }
}

fn read(facts: Vec<TitleFacts>, history: Vec<(&str, Engagement)>) -> (Catalog, Habits) {
    let catalog = Catalog::build(facts);
    let history = history
        .into_iter()
        .map(|(id, engagement)| (id.to_string(), engagement))
        .collect();
    let habits = Habits::read(&catalog, &history, NOW);
    (catalog, habits)
}

#[test]
fn a_title_like_one_they_turned_down_is_told_from_one_like_what_they_finished() {
    let facts = vec![
        film("refused", &[HORROR], &[], ""),
        film("liked", &[COMEDY], &[], ""),
        film("horror", &[HORROR], &[], ""),
        film("comedy", &[COMEDY], &[], ""),
    ];
    let refused = Engagement {
        reaction: Some(Reaction::NotForMe),
        last_at: NOW,
        ..Engagement::default()
    };

    let (catalog, habits) = read(facts, vec![("refused", refused), ("liked", finished(NOW))]);

    let of = |id: &str| habits.refused(catalog.get(id).unwrap());
    assert!(of("horror") > 0.9 && of("comedy") < of("horror"));
}

#[test]
fn what_they_watched_at_this_hour_counts_more_than_what_they_watched_at_the_other_end_of_the_day() {
    let facts = vec![
        film("evening", &[HORROR], &[], ""),
        film("morning", &[COMEDY], &[], ""),
        film("horror", &[HORROR], &[], ""),
        film("comedy", &[COMEDY], &[], ""),
    ];

    let (catalog, habits) = read(
        facts,
        vec![
            ("evening", finished(NOW - 7 * DAY)),
            ("morning", finished(NOW - 7 * DAY - 11 * HOUR)),
        ],
    );

    let of = |id: &str| habits.at_this_hour(catalog.get(id).unwrap());
    assert!(of("horror") > of("comedy"));
}

#[test]
fn two_hours_are_as_near_either_way_round_the_clock() {
    let near = [0, 6, 12, 18, 24].map(|hours| same_hour(NOW - hours * HOUR, NOW));

    assert_eq!(near, [1.0, 0.5, 0.0, 0.5, 1.0]);
}

fn part(id: &str, year: u32) -> TitleFacts {
    TitleFacts {
        collection: Some(7),
        year: Some(year),
        ..film(id, &[], &[], "")
    }
}

#[test]
fn the_part_after_the_last_one_finished_carries_on_and_it_fades_with_the_days() {
    let facts = vec![
        part("one", 1999),
        part("two", 2001),
        part("three", 2003),
        film("other", &[], &[], ""),
    ];

    let (catalog, habits) = read(facts, vec![("two", finished(NOW - 30 * DAY))]);

    let of = |id: &str| habits.carries_on(catalog.get(id).unwrap(), NOW);
    assert_eq!((of("three"), of("one"), of("other")), (0.5, 0.25, 0.0));
}

#[test]
fn a_saga_only_started_is_not_begun() {
    let started = Engagement {
        started: 1,
        furthest: 0.6,
        last_at: NOW,
        ..Engagement::default()
    };

    let (catalog, habits) = read(
        vec![part("one", 1999), part("two", 2001)],
        vec![("one", started)],
    );

    assert_eq!(habits.carries_on(catalog.get("two").unwrap(), NOW), 0.0);
}

#[test]
fn a_saga_is_reached_as_far_as_its_latest_part_finished_whatever_the_order() {
    let catalog = Catalog::build(vec![part("one", 1999), part("three", 2003)]);
    let [early, late] = ["one", "three"].map(|id| catalog.get(id).unwrap());
    let (before, after) = (finished(NOW - DAY), finished(NOW));

    let begun = sagas(&[(late, &before, 1.0), (early, &after, 1.0)]);

    assert_eq!((begun[&7].reached, begun[&7].last_at), (Some(2003), NOW));
}

#[test]
fn another_cut_of_the_part_they_finished_is_not_the_next_one() {
    let facts = vec![part("two", 2001), part("two again", 2001)];

    let (catalog, habits) = read(facts, vec![("two", finished(NOW))]);

    assert_eq!(
        habits.carries_on(catalog.get("two again").unwrap(), NOW),
        0.5
    );
}
