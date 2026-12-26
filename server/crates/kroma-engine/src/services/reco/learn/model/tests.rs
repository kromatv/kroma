use super::*;
use crate::services::reco::catalog::test_support::film;
use crate::services::reco::learn::Signal;
use crate::services::reco::Catalog;

fn reading(told: &[(Signal, f32)]) -> Reading {
    let mut reading = Reading::default();
    for (signal, value) in told {
        reading[*signal as usize] = *value;
    }
    reading
}

fn titles() -> (Catalog, [Reading; 4]) {
    let catalog = Catalog::build(
        ["asked", "fresh", "plain", "rated"]
            .iter()
            .map(|id| film(id, &[], &[], ""))
            .collect(),
    );
    let readings = [
        reading(&[(Signal::AskedFor, 1.0)]),
        reading(&[(Signal::Fresh, 1.0)]),
        reading(&[]),
        reading(&[(Signal::Rating, 1.0)]),
    ];
    (catalog, readings)
}

fn first(model: &Model, viewer: &str) -> String {
    let (catalog, readings) = titles();
    let pool: Vec<&Title> = catalog.titles.iter().collect();
    model.rank(viewer, (&pool, &readings))[0]
        .title
        .facts
        .id
        .clone()
}

fn taking(viewer: &str, taken: usize, times: usize) -> Vec<Choice> {
    let (_, readings) = titles();
    (0..times)
        .map(|_| Choice::new(viewer, (&readings, taken), 0))
        .collect()
}

#[test]
fn before_anything_is_learnt_titles_score_as_the_home_weighs_them() {
    let (catalog, readings) = titles();
    let pool: Vec<&Title> = catalog.titles.iter().collect();

    let ranked = Model::learn(&[], 8.0).rank("ana", (&pool, &readings));

    let scored: Vec<(&str, f32)> = ranked
        .iter()
        .map(|s| (s.title.facts.id.as_str(), s.score))
        .collect();
    assert_eq!(
        scored,
        [
            ("fresh", 0.40),
            ("rated", 0.17),
            ("asked", 0.0),
            ("plain", 0.0)
        ]
    );
}

#[test]
fn what_a_household_takes_comes_first_for_everybody_and_each_viewers_own_for_them() {
    let mut choices = taking("ana", 0, 30);
    choices.extend(taking("bob", 3, 12));

    let model = Model::learn(&choices, 1.0);
    let alike = model.for_all_alike();

    let own = ["ana", "bob", "somebody new"].map(|viewer| first(&model, viewer));
    assert_eq!(own, ["asked", "rated", "asked"]);
    assert_eq!(first(&alike, "bob"), "asked");
}

#[test]
fn a_lesson_says_what_was_learnt_beside_what_the_home_weighs() {
    let model = Model::learn(&taking("ana", 0, 30), 1.0);

    let lessons = model.lessons();

    let of = |name: &str| *lessons.iter().find(|l| l.signal == name).unwrap();
    assert_eq!(lessons.len(), SIGNALS.len());
    assert_eq!(lessons[0].signal, "asked for by the viewer");
    assert_eq!((lessons[0].home, of("season").learnt), (0.0, 0.0));
    assert!(lessons[0].learnt > 0.0 && of("added this month").learnt < of("added this month").home);
}

#[test]
fn what_viewers_turn_from_is_told_first_when_it_counts_most() {
    let model = Model::learn(&taking("ana", 2, 30), 1.0);

    let lessons = model.lessons();

    let fresh = lessons
        .iter()
        .find(|l| l.signal == "added this month")
        .unwrap();
    let spread = (0.25f32 * 0.75).sqrt();
    assert!(lessons[0].learnt < 0.0, "{:?}", lessons[0]);
    assert!(
        (fresh.home - model.warmth * 0.40 * spread).abs() < 1e-4,
        "{fresh:?}"
    );
}
