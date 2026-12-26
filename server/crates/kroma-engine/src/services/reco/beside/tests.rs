use super::*;
use crate::db::TitleFacts;
use crate::services::reco::catalog::test_support::{film, series};
use crate::services::reco::genre::{ADVENTURE, ANIMATION, COMEDY, HORROR, SCIENCE_FICTION};
use crate::services::reco::Traits;

fn part_of(saga: u64, id: &str, year: u32) -> TitleFacts {
    TitleFacts {
        collection: Some(saga),
        year: Some(year),
        ..film(id, &[SCIENCE_FICTION], &[], "")
    }
}

struct Asked {
    facts: Vec<TitleFacts>,
    vectors: HashMap<String, f32>,
    seen: HashSet<String>,
}

fn library(facts: Vec<TitleFacts>) -> Asked {
    Asked {
        facts,
        vectors: HashMap::new(),
        seen: HashSet::new(),
    }
}

impl Asked {
    fn near(mut self, vectors: &[(&str, f32)]) -> Self {
        self.vectors = vectors
            .iter()
            .map(|(id, cosine)| (id.to_string(), *cosine))
            .collect();
        self
    }

    fn seen(mut self, ids: &[&str]) -> Self {
        self.seen = ids.iter().map(ToString::to_string).collect();
        self
    }

    fn beside(&self, id: &str, nearness: &Nearness) -> Vec<String> {
        let catalog = Catalog::build_with(self.facts.clone(), &Traits::BESIDE);
        let seed = Seed {
            title: catalog.get(id).unwrap(),
            vectors: &self.vectors,
            seen: &self.seen,
        };
        let offered = seed.offer(&seed.read(&catalog, |_| true), nearness);
        offered
            .into_iter()
            .map(|title| title.facts.id.clone())
            .collect()
    }

    fn rail(&self, id: &str) -> Vec<String> {
        self.beside(id, &Nearness::RAIL)
    }
}

fn trilogy() -> Vec<TitleFacts> {
    vec![
        part_of(7, "first", 1985),
        part_of(7, "second", 1989),
        part_of(7, "third", 1990),
        film("stranger", &[SCIENCE_FICTION], &[], ""),
    ]
}

#[test]
fn the_next_part_of_a_saga_comes_first_then_the_later_ones_then_the_earlier() {
    let library = library(trilogy()).near(&[
        ("stranger", 0.9),
        ("first", 0.1),
        ("second", 0.1),
        ("third", 0.1),
    ]);

    assert_eq!(library.rail("first"), ["second", "third", "stranger"]);
    assert_eq!(library.rail("second"), ["third", "first", "stranger"]);
}

#[test]
fn a_part_already_seen_comes_after_the_ones_that_are_not() {
    let library = library(trilogy()).seen(&["second"]);

    assert_eq!(library.rail("first"), ["third", "second", "stranger"]);
}

#[test]
fn a_saga_seen_to_the_end_makes_way_for_a_film_that_is_not() {
    let whole = library(trilogy()).seen(&["second", "third"]);
    let everything = library(trilogy()).seen(&["second", "third", "stranger"]);

    assert_eq!(whole.rail("first"), ["stranger", "second", "third"]);
    assert_eq!(everything.rail("first"), ["second", "third", "stranger"]);
}

#[test]
fn a_film_already_seen_comes_after_every_other_one() {
    let facts = vec![
        film("seed", &[COMEDY], &["Bill Murray"], ""),
        film("twin", &[COMEDY], &["Bill Murray"], ""),
        film("far", &[HORROR], &[], ""),
    ];

    assert_eq!(library(facts.clone()).rail("seed"), ["twin", "far"]);
    assert_eq!(library(facts).seen(&["twin"]).rail("seed"), ["far", "twin"]);
}

#[test]
fn a_long_saga_leads_with_a_few_parts_and_ranks_the_others() {
    let mut facts: Vec<TitleFacts> = (0..12)
        .map(|n| part_of(7, &format!("part{n:02}"), 1960 + n))
        .collect();
    facts.push(TitleFacts {
        year: Some(1960),
        ..film("listed", &[SCIENCE_FICTION], &[], "")
    });
    facts[0].also_liked = vec![99];
    facts[12].tmdb_id = Some(99);

    let rail = library(facts).rail("part00");

    assert_eq!(
        rail[..9],
        [
            "part01", "part02", "part03", "part04", "part05", "part06", "part07", "part08",
            "listed"
        ]
    );
    assert_eq!(rail.len(), 12);
}

#[test]
fn a_film_held_twice_is_offered_once_and_never_beside_itself() {
    let twice = |id: &str, tmdb| TitleFacts {
        tmdb_id: Some(tmdb),
        ..film(id, &[COMEDY], &[], "")
    };
    let facts = vec![
        twice("seed", 1),
        twice("seed-copy", 1),
        twice("other", 2),
        twice("other-copy", 2),
    ];

    assert_eq!(library(facts).rail("seed"), ["other"]);
}

#[test]
fn a_show_s_provider_id_is_not_a_film_s() {
    let facts = vec![
        TitleFacts {
            tmdb_id: Some(1),
            also_liked: vec![2],
            ..series("show", &[COMEDY])
        },
        TitleFacts {
            tmdb_id: Some(1),
            ..film("same-number", &[COMEDY], &[], "")
        },
        TitleFacts {
            tmdb_id: Some(2),
            ..film("listed-as-a-show", &[HORROR], &[], "")
        },
    ];

    assert_eq!(
        library(facts).rail("show"),
        ["same-number", "listed-as-a-show"]
    );
}

const ALONE: Nearness = Nearness {
    saga: 0,
    listed: 0.0,
    ties: [0.0; TIES.len()],
};

fn strangers() -> Vec<TitleFacts> {
    vec![
        TitleFacts {
            tmdb_id: Some(1),
            also_liked: vec![5, 3],
            ..film("seed", &[COMEDY], &["Bill Murray"], "")
        },
        TitleFacts {
            tmdb_id: Some(2),
            rating: Some(9.0),
            ..film("acclaimed", &[HORROR], &[], "")
        },
        TitleFacts {
            tmdb_id: Some(3),
            rating: Some(3.0),
            ..film("listed", &[HORROR], &[], "")
        },
        TitleFacts {
            tmdb_id: Some(4),
            also_liked: vec![1],
            rating: Some(3.0),
            ..film("lists-it", &[ADVENTURE], &[], "")
        },
        TitleFacts {
            rating: Some(3.0),
            ..film("alike", &[COMEDY], &["Bill Murray"], "")
        },
    ]
}

#[test]
fn each_signal_brings_forward_the_film_it_speaks_for() {
    let library = library(strangers()).near(&[
        ("acclaimed", 0.1),
        ("listed", 0.2),
        ("alike", 0.3),
        ("lists-it", 0.4),
    ]);
    let first = |nearness: Nearness| library.beside("seed", &nearness).remove(0);

    assert_eq!(first(ALONE.with(Tie::Traits, 1.0)), "alike");
    assert_eq!(first(ALONE.with(Tie::Rating, 1.0)), "acclaimed");
    assert_eq!(first(ALONE.with(Tie::Embeddings, 1.0)), "lists-it");
    assert_eq!(
        library.beside(
            "seed",
            &Nearness {
                listed: 1.0,
                ..ALONE
            }
        )[..2],
        ["lists-it", "listed"]
    );
}

#[test]
fn a_film_no_module_has_embedded_is_ranked_on_the_rest() {
    let facts = vec![
        film("seed", &[COMEDY], &["Bill Murray"], ""),
        film("alike", &[COMEDY], &["Bill Murray"], ""),
        film("near", &[HORROR], &[], ""),
        film("far", &[HORROR], &[], ""),
    ];

    let rail = library(facts)
        .near(&[("near", 0.9), ("far", 0.1)])
        .rail("seed");

    assert_eq!(rail, ["alike", "near", "far"]);
}

#[test]
fn a_place_on_the_list_counts_for_less_the_lower_it_is_and_nothing_past_the_twentieth() {
    let listing = |place: usize| {
        let mut also_liked: Vec<u64> = (100..130).collect();
        also_liked.insert(place, 1);
        let facts = vec![
            TitleFacts {
                also_liked,
                ..film("seed", &[], &[], "")
            },
            TitleFacts {
                tmdb_id: Some(1),
                ..film("other", &[], &[], "")
            },
        ];
        let catalog = Catalog::build(facts);
        place_on_list(catalog.get("seed").unwrap(), catalog.get("other").unwrap())
    };

    assert_eq!((listing(0), listing(10), listing(20)), (1.0, 0.5, 0.0));
}

#[test]
fn a_shows_list_names_shows_and_never_the_film_that_has_the_same_number() {
    let facts = vec![
        TitleFacts {
            show: true,
            also_liked: vec![1],
            ..film("seed", &[], &[], "")
        },
        TitleFacts {
            tmdb_id: Some(1),
            ..film("other", &[], &[], "")
        },
    ];
    let catalog = Catalog::build(facts);

    let place = place_on_list(catalog.get("seed").unwrap(), catalog.get("other").unwrap());

    assert_eq!(place, 0.0);
}

#[test]
fn close_embeddings_are_told_apart_on_the_whole_of_their_share() {
    let facts = vec![
        film("seed", &[], &[], ""),
        film("near", &[], &[], ""),
        TitleFacts {
            rating: Some(9.0),
            ..film("acclaimed", &[], &[], "")
        },
        film("far", &[], &[], ""),
    ];
    let library = library(facts).near(&[("near", 0.52), ("acclaimed", 0.51), ("far", 0.50)]);

    let offered = library.beside(
        "seed",
        &ALONE.with(Tie::Embeddings, 1.0).with(Tie::Rating, 1.0),
    );

    assert_eq!(offered[0], "near");
}

fn about(themes: &[&str], facts: TitleFacts) -> TitleFacts {
    TitleFacts {
        keywords: themes.iter().map(ToString::to_string).collect(),
        ..facts
    }
}

#[test]
fn a_film_on_the_same_themes_leads_then_one_of_the_same_genre_then_one_with_the_same_lead() {
    let facts = vec![
        about(
            &["time loop", "winter"],
            film("seed", &[SCIENCE_FICTION], &["Bill Murray"], ""),
        ),
        about(
            &["golf", "heist"],
            film("lead", &[COMEDY], &["Bill Murray"], ""),
        ),
        about(
            &["robot", "ocean"],
            film("genre", &[SCIENCE_FICTION], &[], ""),
        ),
        about(&["time loop", "winter"], film("themes", &[HORROR], &[], "")),
    ];

    assert_eq!(library(facts).rail("seed"), ["themes", "genre", "lead"]);
}

#[test]
fn of_two_films_as_near_the_drawn_one_leads_beside_a_drawn_one_and_the_best_known_elsewhere() {
    let rated = |votes, facts: TitleFacts| TitleFacts {
        votes: Some(votes),
        ..facts
    };
    let drawn = vec![
        rated(900, film("seed", &[ANIMATION, COMEDY], &[], "")),
        rated(900, film("filmed", &[ADVENTURE], &[], "")),
        rated(900, film("drawn", &[ANIMATION], &[], "")),
    ];
    let known = vec![
        rated(900, film("seed", &[COMEDY], &[], "")),
        rated(40, film("obscure", &[COMEDY], &[], "")),
        rated(9_000, film("known", &[COMEDY], &[], "")),
    ];

    assert_eq!(library(drawn).rail("seed"), ["drawn", "filmed"]);
    assert_eq!(library(known).rail("seed"), ["known", "obscure"]);
}

#[test]
fn the_first_of_the_list_leads_the_same_genre_and_the_last_of_it_does_not() {
    let rail = |place: usize| {
        let mut also_liked: Vec<u64> = (100..119).collect();
        also_liked.insert(place, 1);
        let facts = vec![
            TitleFacts {
                also_liked,
                ..film("seed", &[COMEDY], &[], "")
            },
            film("genre", &[COMEDY], &[], ""),
            TitleFacts {
                tmdb_id: Some(1),
                ..film("listed", &[HORROR], &[], "")
            },
        ];
        library(facts).rail("seed")
    };

    assert_eq!(rail(0), ["listed", "genre"]);
    assert_eq!(rail(19), ["genre", "listed"]);
}
