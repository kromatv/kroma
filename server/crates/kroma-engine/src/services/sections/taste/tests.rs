use super::*;
use crate::db::testing::temp_pool;
use crate::state::SharedState;
use crate::test_support::{seed_library, seed_movie, test_state};

fn unit(x: f32, y: f32) -> Vec<f32> {
    let mut v = vec![x, y];
    normalize(&mut v);
    v
}

fn blobs() -> Vec<Embedded> {
    [
        ("a", 1.0, 0.05),
        ("b", 1.0, 0.0),
        ("c", 0.95, 0.1),
        ("d", 0.05, 1.0),
        ("e", 0.0, 1.0),
        ("f", 0.1, 0.95),
    ]
    .map(|(id, x, y)| (id.to_string(), unit(x, y)))
    .to_vec()
}

fn names(group: &[&Embedded]) -> String {
    group.iter().map(|(id, _)| id.as_str()).collect()
}

#[test]
fn two_blobs_are_told_apart_wherever_the_groups_start_from() {
    let apart = blobs();
    let mixed: Vec<Embedded> = [0, 1, 3, 2, 4, 5].map(|at| apart[at].clone()).to_vec();

    let groups = |vecs: &[Embedded]| kmeans(vecs, 2).iter().map(|g| names(g)).collect::<Vec<_>>();

    assert_eq!(groups(&apart), ["abc", "def"]);
    assert_eq!(groups(&mixed), ["abc", "def"]);
}

#[test]
fn a_group_settles_after_its_centre_moved() {
    let turned = |id: &str, degrees: f32| {
        (
            id.to_string(),
            unit(degrees.to_radians().cos(), degrees.to_radians().sin()),
        )
    };
    let vecs = vec![
        turned("a", 0.0),
        turned("b", 50.0),
        turned("c", 80.0),
        turned("d", 85.0),
        turned("e", 90.0),
    ];

    let groups = kmeans(&vecs, 5 / 2);

    assert_eq!(names(&groups[0]), "a");
    assert_eq!(names(&groups[1]), "bcde");
}

#[test]
fn the_groups_start_from_titles_spread_over_the_whole_history() {
    let quarter = |id: &str, turn: f32| {
        let turn = turn * std::f32::consts::FRAC_PI_2;
        (id.to_string(), vec![turn.cos(), turn.sin()])
    };
    let vecs = [
        quarter("a", 0.0),
        quarter("b", 0.0),
        quarter("c", 1.0),
        quarter("d", 1.0),
        quarter("e", 2.0),
        quarter("f", 2.0),
    ];

    let groups: Vec<String> = kmeans(&vecs, 3).iter().map(|g| names(g)).collect();

    assert_eq!(groups, ["ab", "cd", "ef"]);
}

#[test]
fn a_group_nothing_is_near_to_stays_empty() {
    let same = vec![
        ("a".to_string(), unit(1.0, 0.0)),
        ("b".to_string(), unit(1.0, 0.0)),
    ];

    let held: usize = kmeans(&same, 2).iter().map(Vec::len).sum();

    assert_eq!(held, 2);
}

#[test]
fn the_most_common_words_lead_and_a_tie_goes_to_the_alphabet() {
    let words = [
        "drama", "zeta", "alpha", "drama", "alpha", "zeta", "drama", "rare",
    ]
    .map(String::from);

    assert_eq!(most_common(words.iter(), 3), ["drama", "alpha", "zeta"]);
}

#[test]
fn the_centre_of_a_group_is_of_unit_length_and_a_group_of_none_has_none() {
    let (a, b) = (
        ("a".to_string(), vec![2.0, 0.0]),
        ("b".to_string(), vec![0.0, 2.0]),
    );

    let centre = centroid(&[&a, &b]);

    assert!(centre
        .iter()
        .all(|x| (x - std::f32::consts::FRAC_1_SQRT_2).abs() < 1e-6));
    assert!(centroid(&[]).is_empty());
}

const TITLES: [(&str, &str, [&str; 2], f32, f32); 7] = [
    ("a1", "Airplane!", ["Comedy", "Parody"], 1.0, 0.02),
    ("a2", "Groundhog Day", ["Comedy", "Romance"], 1.0, 0.0),
    ("a3", "The Nice Guys", ["Comedy", "Action"], 0.98, 0.05),
    ("b1", "Heat", ["Thriller", "Crime"], 0.02, 1.0),
    ("b2", "Sicario", ["Thriller", "Crime"], 0.0, 1.0),
    ("b3", "Prisoners", ["Thriller", "Mystery"], 0.05, 0.99),
    ("b4", "Zodiac", ["Thriller", "History"], 0.03, 0.98),
];

fn library() -> SharedState {
    let state = test_state();
    seed_library(&state, "lib-movies", "movies");
    for (id, title, genres, x, y) in TITLES {
        seed_movie(&state, id);
        let meta = serde_json::json!({
            "tmdbId": 1,
            "title": title,
            "overview": null,
            "genres": genres,
            "tmdbUrl": "x",
            "taste": { "keywords": [format!("only {id}"), "ensemble"] },
        });
        state.sql(&format!(
            "UPDATE items SET title = '{title}', metadata = json('{meta}') WHERE id = '{id}'"
        ));
        crate::db::set_item_vector(&state.db, id, &unit(x, y)).unwrap();
    }
    state
}

fn groups(state: &SharedState, watched: &[String], k: usize) -> Vec<Cluster> {
    let cache = VectorCache::new();
    cache.refresh_if_stale(&state.db).unwrap();
    cluster(&state.db, &cache, watched, k)
}

fn watched() -> Vec<String> {
    TITLES.map(|(id, ..)| id.to_string()).to_vec()
}

fn never_embedded() -> Vec<String> {
    (0..20).map(|n| format!("never-embedded-{n}")).collect()
}

#[test]
fn five_embedded_titles_are_the_least_worth_grouping() {
    let state = library();

    assert!(cluster(&temp_pool("taste"), &VectorCache::new(), &[], 3).is_empty());
    assert!(groups(&state, &never_embedded(), 2).is_empty());
    assert!(groups(&state, &watched()[..4], 2).is_empty());
    assert!(!groups(&state, &watched()[..5], 2).is_empty());
    assert!(!groups(&state, &[watched(), never_embedded()].concat(), 2).is_empty());
}

#[test]
fn the_groups_come_back_biggest_first_each_with_what_its_titles_share() {
    let groups = groups(&library(), &watched(), 2);

    let [thrillers, comedies] = groups.as_slice() else {
        panic!("two groups: {groups:?}")
    };
    assert_eq!(thrillers.ids, ["b1", "b4", "b3", "b2"]);
    assert_eq!(thrillers.titles, ["Heat", "Zodiac", "Prisoners", "Sicario"]);
    assert_eq!(
        thrillers.genres,
        ["Thriller", "Crime", "History", "Mystery"]
    );
    assert_eq!(thrillers.keywords[0], "ensemble");
    assert_eq!(comedies.ids.len(), 3);
    assert_eq!(comedies.genres[0], "Comedy");
}

#[test]
fn a_group_names_six_titles_at_most() {
    assert_eq!(groups(&library(), &watched(), 1)[0].titles.len(), 6);
}

#[test]
fn as_many_groups_are_made_as_the_history_can_support() {
    let state = library();

    let many = groups(&state, &watched(), 100);

    assert!(many.len() <= TITLES.len() && many.iter().all(|group| !group.ids.is_empty()));
    assert_eq!(groups(&state, &watched(), 0).len(), 1);
}

#[test]
fn a_library_half_way_through_a_bigger_embedder_waits_for_the_rest_of_it() {
    let state = library();
    crate::db::set_item_vector(&state.db, "a1", &[0.5, 0.5, 0.5, 0.5]).unwrap();

    assert!(groups(&state, &watched(), 2).is_empty());
}
