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

const TITLES: [&str; 4] = ["asked", "fresh", "plain", "rated"];

fn readings() -> [Reading; 4] {
    [
        reading(&[(Signal::AskedFor, 1.0)]),
        reading(&[(Signal::Fresh, 1.0)]),
        reading(&[]),
        reading(&[(Signal::Rating, 1.0)]),
    ]
}

fn scores(model: &Model, viewer: &str) -> HashMap<String, f32> {
    let catalog = Catalog::build(TITLES.iter().map(|id| film(id, &[], &[], "")).collect());
    let pool: Vec<&Title> = catalog.titles.iter().collect();
    let ranked = model.rank((viewer, 0), (&pool, &readings()));
    assert!(ranked.windows(2).all(|pair| pair[0].score >= pair[1].score));
    ranked
        .iter()
        .map(|scored| (scored.title.facts.id.clone(), scored.score))
        .collect()
}

fn first(model: &Model, viewer: &str) -> String {
    let scores = scores(model, viewer);
    let best = scores.into_iter().max_by(|a, b| a.1.total_cmp(&b.1));
    best.unwrap().0
}

fn taking(viewer: &str, taken: usize, times: usize) -> Vec<Choice> {
    (0..times)
        .map(|_| Choice::new(viewer, (&readings(), taken), 0))
        .collect()
}

#[test]
fn before_anything_is_learnt_titles_stand_as_the_home_weighs_them() {
    let scores = scores(&Model::learn(&[], 8.0), "ana");

    let near = |id: &str, wanted: f32| (scores[id] - wanted).abs() <= 0.03;
    assert!(
        near("fresh", 1.0) && near("rated", 0.17 / 0.40),
        "{scores:?}"
    );
    assert_eq!((scores["asked"], scores["plain"]), (0.0, 0.0));
}

#[test]
fn titles_nothing_tells_apart_all_score_the_same() {
    let catalog = Catalog::build(vec![film("a", &[], &[], ""), film("b", &[], &[], "")]);
    let pool: Vec<&Title> = catalog.titles.iter().collect();

    let alike = Model::learn(&[], 8.0).rank(("ana", 0), (&pool, &[Reading::default(); 2]));

    let told: Vec<(&str, f32)> = alike
        .iter()
        .map(|s| (s.title.facts.id.as_str(), s.score))
        .collect();
    assert_eq!(told, [("a", 0.0), ("b", 0.0)]);
}

#[test]
fn a_model_is_read_back_and_says_when_it_weighs_other_signals() {
    let mut choices = taking("ana", 0, 30);
    choices.extend(taking("bob", 3, 12));
    let model = Model::learn(&choices, 1.0);

    let json = serde_json::to_string(&model).unwrap();
    let older = json.replacen("embeddings", "something else", 1);

    let read = |json: &str| serde_json::from_str::<Model>(json).unwrap();
    assert_eq!(read(&json), model);
    assert_ne!(older, json);
    assert!(read(&json).weighs_what_is_read());
    assert!(!read(&older).weighs_what_is_read());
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

#[test]
fn scores_run_from_nought_to_one_when_what_was_learnt_only_pulls_down() {
    let scores = scores(&Model::learn(&taking("ana", 2, 30), 1.0), "ana");

    let (low, high) = span(scores.values().copied()).unwrap();
    assert!((0.0..=0.03).contains(&low), "{scores:?}");
    assert!((low + high - 1.0).abs() <= 0.03, "{scores:?}");
    assert!((scores["plain"] - 1.0).abs() <= 0.03, "{scores:?}");
}
