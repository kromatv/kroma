use super::test_support::{film, series};
use super::*;
use crate::services::reco::genre::{COMEDY, CRIME, HORROR, SCIENCE_FICTION};

#[test]
fn two_films_sharing_a_director_resemble_each_other_more_than_two_sharing_a_genre() {
    let catalog = Catalog::build(vec![
        film("a", &[SCIENCE_FICTION], &[], "Denis Villeneuve"),
        film("b", &[COMEDY], &[], "Denis Villeneuve"),
        film("c", &[SCIENCE_FICTION], &[], "Somebody Else"),
        film("d", &[SCIENCE_FICTION], &[], ""),
        film("e", &[SCIENCE_FICTION], &[], ""),
    ]);
    let get = |id: &str| catalog.get(id).unwrap();

    let by_director = get("a").likeness(get("b")).whole;
    let by_genre = get("a").likeness(get("c")).whole;

    assert!(by_director > by_genre, "{by_director} vs {by_genre}");
}

#[test]
fn a_title_resembles_itself_fully_and_a_stranger_barely() {
    let catalog = Catalog::build(vec![
        film("a", &[HORROR], &["Toni Collette"], "Ari Aster"),
        TitleFacts {
            year: Some(1950),
            show: true,
            ..film("z", &[COMEDY], &["Somebody"], "Nobody")
        },
    ]);
    let get = |id: &str| catalog.get(id).unwrap();

    assert!((get("a").likeness(get("a")).whole - 1.0).abs() < 1e-5);
    assert!(get("a").likeness(get("z")).whole < 1e-5);
}

#[test]
fn a_science_fiction_show_shares_its_genre_with_a_science_fiction_film() {
    let catalog = Catalog::build(vec![
        film("film", &[SCIENCE_FICTION], &[], ""),
        series("serie", &[10765]),
    ]);

    assert!(catalog.get("serie").unwrap().has_genre(SCIENCE_FICTION));
    assert!(catalog.get("film").unwrap().likeness(catalog.get("serie").unwrap()).whole > 0.0);
}

#[test]
fn a_library_that_only_stored_genre_names_is_ranked_on_the_same_ids() {
    let named = TitleFacts {
        genre_ids: Vec::new(),
        genre_names: vec!["Horreur".into(), "Maison".into()],
        ..film("old", &[], &[], "")
    };

    let catalog = Catalog::build(vec![named]);
    let old = catalog.get("old").unwrap();

    assert_eq!(old.genres, [HORROR]);
    assert!(old.weight_of(&Feature::NamedGenre("maison".into())) > 0.0);
}

#[test]
fn a_credited_name_folds_case_and_spacing() {
    assert_eq!(person_key("  Tom   HARDY "), "tom hardy");
}

#[test]
fn the_home_leaves_keywords_sagas_and_studios_out_of_a_title() {
    let dune = TitleFacts {
        keywords: vec!["desert".into()],
        collection: Some(726871),
        studios: vec!["Legendary Pictures".into()],
        ..film("dune", &[SCIENCE_FICTION], &[], "Denis Villeneuve")
    };

    let catalog = Catalog::build(vec![dune]);

    let kinds = &catalog.get("dune").unwrap().features;
    assert!(!kinds.iter().any(|(feature, _)| matches!(
        feature,
        Feature::Keyword(_) | Feature::Collection(_) | Feature::Studio(_)
    )));
}

#[test]
fn two_parts_of_one_saga_resemble_each_other_more_than_two_films_of_one_genre_once_sagas_count() {
    let part = |id: &str, director: &str| TitleFacts {
        collection: Some(726871),
        ..film(id, &[SCIENCE_FICTION], &[], director)
    };
    let traits = Traits { collection: 1.0, ..Traits::HOME };
    let catalog = Catalog::build_with(
        vec![
            part("dune", "Denis Villeneuve"),
            part("dune2", "Somebody Else"),
            film("arrival", &[SCIENCE_FICTION], &[], "A Third One"),
        ],
        &traits,
    );
    let get = |id: &str| catalog.get(id).unwrap();

    assert!(get("dune").likeness(get("dune2")).whole > get("dune").likeness(get("arrival")).whole);
}

#[test]
fn a_titles_keywords_share_out_the_weight_of_one_trait() {
    let traits = Traits { keywords: 0.8, ..Traits::HOME };
    let heist = TitleFacts {
        keywords: ["heist", "Vault", "crew", "betrayal"].map(String::from).to_vec(),
        ..film("heat", &[CRIME], &[], "")
    };

    let (_, features) = traits.of(&heist);

    let keywords: Vec<_> = features.iter().filter(|(feature, _)| matches!(feature, Feature::Keyword(_))).collect();
    assert_eq!(keywords.len(), 4);
    assert!(keywords.iter().all(|(_, weight)| (weight - 0.4).abs() < 1e-6));
    assert!(features.contains(&(Feature::Keyword("vault".into()), 0.4)));
}

#[test]
fn a_studio_counts_when_its_weight_does() {
    let traits = Traits { studio: 0.3, ..Traits::HOME };
    let heat = TitleFacts {
        studios: vec!["Warner  Bros.".into()],
        ..film("heat", &[CRIME], &[], "")
    };

    let (_, features) = traits.of(&heat);

    let studios: Vec<_> = features.iter().filter(|(feature, _)| feature.kind() == Kind::Studio).collect();
    assert_eq!(studios, [&(Feature::Studio("warner bros.".into()), 0.3)]);
}

#[test]
fn a_title_is_known_by_its_decade_and_the_first_three_billed_count_for_more() {
    let cast = ["One", "Two", "Three", "Four"];
    let heat = TitleFacts { year: Some(1995), ..film("heat", &[CRIME], &cast, "") };

    let (_, features) = Traits::HOME.of(&heat);

    let weight = |feature: Feature| features.iter().find(|(f, _)| *f == feature).map(|(_, weight)| *weight);
    assert_eq!(weight(Feature::Decade(1990)), Some(Traits::HOME.decade));
    let billed = cast.map(|name| weight(Feature::Cast(person_key(name))).unwrap());
    let (lead, support) = (Traits::HOME.lead, Traits::HOME.support);
    assert_eq!(billed, [lead, lead, lead, support]);
}

#[test]
fn features_are_scaled_to_a_length_of_one_and_ones_that_weigh_nothing_stay_at_nothing() {
    let scaled = |weights: [f32; 2]| -> Vec<f32> {
        let features = weights.into_iter().map(|weight| (Feature::Show(true), weight)).collect();
        unit(features).into_iter().map(|(_, weight)| weight).collect()
    };

    assert_eq!(scaled([3.0, 4.0]), [0.6, 0.8]);
    assert_eq!(scaled([0.0, 0.0]), [0.0, 0.0]);
}

#[test]
fn titles_resemble_each_other_kind_by_kind_whatever_else_they_are_made_of() {
    let catalog = Catalog::build(vec![
        film("a", &[COMEDY, CRIME], &["Bill Murray"], "Wes Anderson"),
        film("b", &[COMEDY, CRIME], &["Somebody"], ""),
        film("c", &[COMEDY], &["Bill Murray", "Somebody"], "Wes Anderson"),
    ]);
    let get = |id: &str| catalog.get(id).unwrap();
    let of = |other: &str, kind: Kind| get("a").likeness(get(other)).by_kind[kind as usize];

    assert!((of("b", Kind::Genre) - 1.0).abs() < 1e-5);
    assert_eq!((of("b", Kind::Cast), of("b", Kind::Director)), (0.0, 0.0));
    assert!(of("c", Kind::Genre) > 0.3 && of("c", Kind::Genre) < 0.9);
    assert!((of("c", Kind::Cast) - 0.5f32.sqrt()).abs() < 1e-5);
    assert!((of("c", Kind::Director) - 1.0).abs() < 1e-5);
}
