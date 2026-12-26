use super::super::super::beside::Tie;
use super::*;
use crate::db::TitleFacts;
use crate::services::reco::catalog::test_support::{film, series};
use crate::services::reco::genre::{COMEDY, HORROR};
use crate::services::sections::VectorCache;

const PAIRS: u64 = 30;

fn taught(library: &[TitleFacts]) -> Option<Taught> {
    let vectors = VectorCache::new();
    let past = Replay {
        library,
        events: &[],
        asked: &[],
        shown: &[],
        vectors: &vectors,
    };
    past.taught()
}

// Two films of one year and of nothing else in common list each other, and
// every film has a twin by cast and genre that nobody lists.
fn listed_by_year() -> Vec<TitleFacts> {
    let made = |id: String, (tmdb, listed): (u64, u64), (year, cast): (u64, u64)| TitleFacts {
        tmdb_id: Some(tmdb),
        also_liked: vec![listed],
        year: Some(1900 + 4 * year as u32),
        ..film(&id, &[COMEDY], &[&format!("Actor {cast}")], "")
    };
    (0..PAIRS)
        .flat_map(|n| {
            let (one, other) = (2 * n + 1, 2 * n + 2);
            [
                made(format!("one-{n}"), (one, other), (n, n)),
                made(format!("other-{n}"), (other, one), (n, (n + 7) % PAIRS)),
            ]
        })
        .collect()
}

#[test]
fn what_half_of_the_lists_have_in_common_finds_the_films_on_the_other_half() {
    let taught = taught(&listed_by_year()).unwrap();

    assert_eq!(
        (taught.films, taught.offered.pairs, taught.learnt.pairs),
        (60, 60, 60)
    );
    assert!(taught.learnt.first > 50, "{}", taught.lines()[2]);
    assert!(taught.offered.first < 10, "{}", taught.lines()[1]);
    assert!(
        taught.higher > 50 && taught.lower == 0,
        "{} {}",
        taught.higher,
        taught.lower
    );
    assert!(
        taught.weights[Tie::Years as usize] > 1.0,
        "{:?}",
        taught.weights
    );
}

#[test]
fn the_rail_takes_the_weights_taught_and_keeps_the_share_of_the_list() {
    let taught = taught(&listed_by_year()).unwrap();

    let nearness = taught.nearness();

    let whole = |ties: &Ties| ties.iter().map(|weight| weight.abs()).sum::<f32>();
    assert_eq!(
        (nearness.saga, nearness.ties),
        (Nearness::RAIL.saga, taught.weights)
    );
    let (now, then) = (nearness.listed / whole(&nearness.ties), 11.0 / 39.9);
    assert!((now - then).abs() < 1e-4, "{now} {then}");
}

#[test]
fn the_other_films_of_a_saga_and_the_copies_of_one_are_not_looked_for() {
    let listed = |id: &str, (tmdb, listed): (u64, u64), saga| TitleFacts {
        tmdb_id: Some(tmdb),
        also_liked: vec![listed],
        collection: saga,
        ..film(id, &[COMEDY], &[], "")
    };
    let saga = [
        listed("first", (1, 2), Some(7)),
        listed("second", (2, 1), Some(7)),
    ];
    let copies = [
        listed("copy", (3, 3), None),
        listed("other-copy", (3, 3), None),
    ];
    let strangers = [listed("a", (4, 5), None), listed("b", (5, 4), None)];
    let sagas_of_their_own = [listed("c", (6, 7), Some(8)), listed("d", (7, 6), Some(9))];

    assert!(taught(&saga).is_none());
    assert!(taught(&copies).is_none());
    assert_eq!(taught(&strangers).unwrap().offered.pairs, 2);
    assert_eq!(taught(&sagas_of_their_own).unwrap().offered.pairs, 2);
    let mixed = taught(&[saga, strangers].concat()).unwrap();
    assert_eq!((mixed.films, mixed.offered.pairs), (2, 2));
}

#[test]
fn a_film_is_looked_for_by_what_the_other_half_of_the_lists_taught_alone() {
    let rated = |tmdb: u64, votes, also_liked| TitleFacts {
        tmdb_id: Some(tmdb),
        votes: Some(votes),
        also_liked,
        ..film(&tmdb.to_string(), &[COMEDY], &[], "")
    };
    let (known_by_all, known_by_none) = (rated(1, 30_000, vec![]), rated(2, 0, vec![]));
    let lists_each_in_turn = (0..40).map(|n| rated(10 + n, 200, vec![1 + n % 2]));
    let library: Vec<TitleFacts> = [known_by_all, known_by_none]
        .into_iter()
        .chain(lists_each_in_turn)
        .collect();

    let taught = taught(&library).unwrap();

    assert_eq!((taught.learnt.pairs, taught.learnt.first), (40, 0));
}

#[test]
fn a_film_found_at_the_same_place_was_placed_neither_higher_nor_lower() {
    let listed = |id: &str, tmdb, listed| TitleFacts {
        tmdb_id: Some(tmdb),
        also_liked: vec![listed],
        ..film(id, &[COMEDY], &[], "")
    };

    let taught = taught(&[listed("a", 1, 2), listed("b", 2, 1)]).unwrap();

    assert_eq!((taught.offered.first, taught.learnt.first), (2, 2));
    assert_eq!((taught.higher, taught.lower), (0, 0));
}

#[test]
fn what_moves_a_film_the_most_is_told_first() {
    let of = |years, studios| {
        Nearness {
            ties: Ties::default(),
            ..Nearness::RAIL
        }
        .with(Tie::Years, years)
        .with(Tie::Studios, studios)
        .ties
    };
    let taught = Taught {
        films: 0,
        weights: of(-2.0, 3.0),
        reach: of(0.5, 0.1),
        offered: Found::default(),
        learnt: Found::default(),
        higher: 0,
        lower: 0,
    };

    assert!(
        taught
            .lessons()
            .starts_with("years -2.00 (-1.00), studios +3.00 (+0.30), "),
        "{}",
        taught.lessons()
    );
}

#[test]
fn a_series_is_neither_asked_about_nor_in_the_way() {
    let listing = |facts: TitleFacts, (tmdb, listed): (u64, u64)| TitleFacts {
        tmdb_id: Some(tmdb),
        also_liked: vec![listed],
        ..facts
    };
    let library = [
        listing(film("a", &[COMEDY], &[], ""), (1, 2)),
        listing(film("b", &[HORROR], &[], ""), (2, 9)),
        listing(series("twin", &[COMEDY]), (3, 4)),
        listing(series("listed", &[COMEDY]), (4, 3)),
        listing(series("lists-the-number-of-a-film", &[COMEDY]), (5, 1)),
    ];

    let taught = taught(&library).unwrap();

    assert_eq!(seeds(&Catalog::build(library.to_vec())).len(), 1);
    assert_eq!(
        (taught.films, taught.offered.pairs, taught.offered.first),
        (1, 1, 1)
    );
}

#[test]
fn another_listed_film_is_not_in_the_way_and_one_as_near_as_it_is() {
    let case = |listed: [bool; 3]| {
        let catalog = Catalog::build(vec![film("seed", &[], &[], "")]);
        let title = &catalog.titles[0];
        let case = Case {
            title,
            others: vec![title; 3],
            listed: listed.to_vec(),
        };
        let tied = |by: f32| Ties::from([by; TIES.len()]);
        case.places(&tied(1.0), &[tied(0.9), tied(0.5), tied(0.5)])
    };

    assert_eq!(case([true, true, false]), [0, 1]);
    assert_eq!(case([false, true, false]), [2]);
}

#[test]
fn a_long_library_is_asked_about_a_thousand_of_its_films() {
    let library: Vec<TitleFacts> = (0..2_500)
        .map(|n| TitleFacts {
            tmdb_id: Some(n),
            also_liked: vec![(n + 1) % 2_500],
            ..film(&n.to_string(), &[], &[], "")
        })
        .collect();

    assert_eq!(seeds(&Catalog::build(library)).len(), 834);
}

#[test]
fn a_listed_film_is_chosen_over_sixty_others_at_most_and_other_ones_each_turn() {
    let catalog = Catalog::build(vec![film("seed", &[], &[], "")]);
    let title = &catalog.titles[0];
    let case = Case {
        title,
        others: vec![title; 122],
        listed: (0..122).map(|n| n < 2).collect(),
    };
    let ties: Vec<Ties> = (0..122).map(|n| [n as f32; TIES.len()]).collect();
    let left = |turn| {
        case.left(&ties, turn)
            .iter()
            .map(|ties| ties[0] as usize)
            .collect::<Vec<_>>()
    };

    assert_eq!((left(0).len(), &left(0)[..2]), (60, &[2, 4][..]));
    assert_eq!((left(3).len(), &left(3)[..2]), (60, &[3, 5][..]));
    assert_eq!(case.choices(&ties, 0).len(), 2);
}

#[test]
fn the_job_says_what_was_looked_for_how_it_went_and_what_was_learnt() {
    let lines = taught(&listed_by_year()).unwrap().lines();

    assert_eq!(
        lines[0],
        "60 films TMDB lists beside 60 films of the library, sagas left out, looked for without their list."
    );
    assert!(
        lines[1].starts_with("beside a film, ties weighed as offered: a listed film came first "),
        "{}",
        lines[1]
    );
    assert!(
        lines[2].ends_with("films placed higher and 0 lower"),
        "{}",
        lines[2]
    );
    assert!(
        lines[3]
            .starts_with("What the lists taught, the weight then how far it moves a film: years +"),
        "{}",
        lines[3]
    );
    assert_eq!(lines.len(), 4);
}
