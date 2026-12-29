use std::collections::{HashMap, HashSet};

use super::*;
use crate::db::TitleFacts;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::genre::{COMEDY, HORROR};
use crate::services::reco::{Catalog, Traits};

fn seed() -> TitleFacts {
    TitleFacts {
        year: Some(2000),
        votes: Some(30_000),
        rating: Some(9.0),
        keywords: vec!["heist".into(), "casino".into()],
        studios: vec!["A24".into()],
        ..film(
            "seed",
            &[COMEDY],
            &["Bill Murray", "Owen Wilson"],
            "Wes Anderson",
        )
    }
}

fn beside(others: Vec<TitleFacts>, vectors: &[(&str, f32)]) -> Vec<Ties> {
    let facts: Vec<TitleFacts> = std::iter::once(seed()).chain(others).collect();
    let catalog = Catalog::build_with(facts, &Traits::BESIDE);
    let vectors: HashMap<String, f32> = vectors
        .iter()
        .map(|(id, near)| (id.to_string(), *near))
        .collect();
    let seed = Seed {
        title: catalog.get("seed").unwrap(),
        vectors: &vectors,
        seen: &HashSet::new(),
    };
    seed.ties(&catalog.titles[1..].iter().collect::<Vec<_>>())
}

#[test]
fn a_film_is_tied_by_what_it_has_in_common_and_by_nothing_else() {
    let nothing = TitleFacts {
        year: None,
        ..film("nothing", &[HORROR, ANIMATION], &["Somebody"], "Nobody")
    };
    let of =
        |tie: Tie, facts: TitleFacts| beside(vec![nothing.clone(), facts], &[])[1][tie as usize];
    let same = |change: fn(&mut TitleFacts)| {
        let mut facts = TitleFacts {
            id: "same".into(),
            ..nothing.clone()
        };
        change(&mut facts);
        facts
    };

    for (tie, facts) in [
        (Tie::Genres, same(|facts| facts.genre_ids = vec![COMEDY])),
        (Tie::Cast, same(|facts| facts.cast = seed().cast)),
        (
            Tie::Directors,
            same(|facts| facts.directors = seed().directors),
        ),
        (Tie::Themes, same(|facts| facts.keywords = seed().keywords)),
        (Tie::Studios, same(|facts| facts.studios = seed().studios)),
        (Tie::Years, same(|facts| facts.year = Some(2000))),
        (Tie::Drawn, same(|facts| facts.genre_ids = vec![HORROR])),
        (Tie::SameFame, same(|facts| facts.votes = Some(30_000))),
        (Tie::Fame, same(|facts| facts.votes = Some(30_000))),
    ] {
        assert!(of(tie, facts) > 0.999, "{tie:?}");
        assert_eq!(of(tie, nothing.clone()), 0.0, "{tie:?}");
    }
    assert_eq!(of(Tie::Rating, same(|facts| facts.rating = Some(3.0))), 0.3);
}

#[test]
fn one_actor_in_common_ties_less_than_the_whole_cast_and_ten_years_halve_a_tie() {
    let film = |cast: &[&str], year| TitleFacts {
        year: Some(year),
        ..film("other", &[HORROR], cast, "")
    };
    let of = |tie: Tie, facts| beside(vec![facts], &[])[0][tie as usize];

    let shared = of(Tie::Cast, film(&["Bill Murray", "Somebody"], 2010));

    assert!((shared - 0.5).abs() < 0.25, "{shared}");
    assert_eq!(of(Tie::Years, film(&[], 1990)), 0.5);
    assert_eq!(of(Tie::Years, film(&[], 2020)), 0.25);
}

#[test]
fn resemblance_and_embeddings_run_from_the_farthest_film_to_the_nearest() {
    let others = vec![
        film("near", &[COMEDY], &["Bill Murray"], ""),
        film("far", &[HORROR], &[], ""),
        film("not-embedded", &[COMEDY], &[], ""),
    ];

    let ties = beside(others, &[("near", 0.52), ("far", 0.50)]);

    let of = |tie: Tie| {
        ties.iter()
            .map(|ties| ties[tie as usize])
            .collect::<Vec<_>>()
    };
    assert_eq!(of(Tie::Embeddings), [1.0, 0.0, 0.5]);
    let traits = of(Tie::Traits);
    assert_eq!((traits[0], traits[1]), (1.0, 0.0));
    assert!(traits[2] > 0.0 && traits[2] < 1.0, "{traits:?}");
}

#[test]
fn two_films_are_as_well_known_as_each_other_whichever_of_them_is_asked_about() {
    let rated = |id: &str, votes| TitleFacts {
        votes: Some(votes),
        ..film(id, &[], &[], "")
    };
    let catalog = Catalog::build(vec![rated("known", 30_000), rated("unknown", 0)]);
    let (known, unknown) = (&catalog.titles[0], &catalog.titles[1]);

    let of = |a: &Title, b| between(a, b, &a.likeness(b))[Tie::SameFame as usize];

    assert_eq!((of(known, unknown), of(unknown, known)), (0.0, 0.0));
    assert_eq!(of(known, known), 1.0);
}
