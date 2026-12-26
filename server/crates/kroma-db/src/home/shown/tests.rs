use kroma_domain::Permission;

use super::*;
use crate::testing::temp_pool;

fn viewer(pool: &Pool, name: &str) -> String {
    let email = format!("{name}@example.com");
    crate::create_user(pool, &email, name, "hash", &[Permission::Playback])
        .unwrap()
        .id
}

fn note(pool: &Pool, user_id: &str, day: i64, titles: &[&str]) {
    let title_ids: Vec<String> = titles.iter().map(ToString::to_string).collect();
    note_for_you_shown(pool, ForYouHead { user_id, day, title_ids: &title_ids }).unwrap();
}

#[test]
fn a_title_shown_twice_on_one_day_is_noted_once_and_again_the_next_day() {
    let pool = temp_pool("shown-once");
    let ann = viewer(&pool, "ann");

    note(&pool, &ann, 100, &["dune", "heat"]);
    note(&pool, &ann, 100, &["dune"]);
    note(&pool, &ann, 101, &["dune"]);

    let shown = for_you_shown_since(&pool, 0).unwrap();
    let days: Vec<(&str, i64)> = shown.iter().map(|s| (s.title_id.as_str(), s.day)).collect();
    assert_eq!(days, [("dune", 100), ("heat", 100), ("dune", 101)]);
}

#[test]
fn what_a_viewer_was_shown_120_days_ago_is_forgotten_and_nobody_elses() {
    let pool = temp_pool("shown-forgotten");
    let ann = viewer(&pool, "ann");
    let bob = viewer(&pool, "bob");
    note(&pool, &ann, 10, &["old"]);
    note(&pool, &bob, 10, &["old"]);

    note(&pool, &ann, 131, &["new"]);

    let shown = for_you_shown_since(&pool, 0).unwrap();
    let kept: Vec<(&str, &str)> = shown
        .iter()
        .map(|s| (s.user_id.as_str(), s.title_id.as_str()))
        .collect();
    assert_eq!(kept, [(bob.as_str(), "old"), (ann.as_str(), "new")]);
}

#[test]
fn only_the_days_asked_for_are_read() {
    let pool = temp_pool("shown-since");
    let ann = viewer(&pool, "ann");
    note(&pool, &ann, 100, &["dune"]);
    note(&pool, &ann, 105, &["heat"]);

    let shown = for_you_shown_since(&pool, 103).unwrap();

    assert_eq!(shown.len(), 1);
    assert_eq!(shown[0].title_id, "heat");
}

#[test]
fn what_one_viewer_was_shown_is_read_without_the_others() {
    let pool = temp_pool("shown-to");
    let ann = viewer(&pool, "ann");
    let bob = viewer(&pool, "bob");
    note(&pool, &ann, 101, &["heat", "dune"]);
    note(&pool, &ann, 100, &["dune"]);
    note(&pool, &bob, 99, &["alien"]);

    let shown = for_you_shown_to(&pool, &ann).unwrap();

    let told: Vec<(&str, i64)> = shown.iter().map(|s| (s.title_id.as_str(), s.day)).collect();
    assert_eq!(told, [("dune", 100), ("dune", 101), ("heat", 101)]);
}
