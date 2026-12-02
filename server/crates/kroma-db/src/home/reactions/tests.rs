use kroma_domain::Permission;

use super::*;
use crate::testing::temp_pool;

fn viewer(pool: &Pool, name: &str) -> String {
    let email = format!("{name}@example.com");
    crate::create_user(pool, &email, name, "hash", &[Permission::Playback])
        .unwrap()
        .id
}

fn said(pool: &Pool, user_id: &str) -> Vec<(String, Reaction)> {
    reactions(pool, user_id)
        .unwrap()
        .into_iter()
        .map(|(id, reaction, _)| (id, reaction))
        .collect()
}

fn titles(pool: &Pool, user_id: &str) -> Vec<String> {
    not_interested(pool, user_id)
        .unwrap()
        .into_iter()
        .map(|(id, _)| id)
        .collect()
}

#[test]
fn a_title_said_twice_is_held_once_and_only_for_the_viewer_who_said_it() {
    let pool = temp_pool("reactions-once");
    let ann = viewer(&pool, "ann");
    let bob = viewer(&pool, "bob");

    mark_not_interested(&pool, &ann, "dune").unwrap();
    mark_not_interested(&pool, &ann, "dune").unwrap();

    assert_eq!(titles(&pool, &ann), ["dune"]);
    assert!(titles(&pool, &bob).is_empty());
}

#[test]
fn a_new_reaction_replaces_the_last_one_on_the_same_title() {
    let pool = temp_pool("reactions-replace");
    let ann = viewer(&pool, "ann");

    react(&pool, &ann, ("dune", Reaction::NotForMe)).unwrap();
    react(&pool, &ann, ("dune", Reaction::Love)).unwrap();

    assert_eq!(said(&pool, &ann), [("dune".to_string(), Reaction::Love)]);
    assert!(titles(&pool, &ann).is_empty());
}

#[test]
fn forgetting_a_reaction_leaves_the_others_and_twice_changes_nothing() {
    let pool = temp_pool("reactions-forget");
    let ann = viewer(&pool, "ann");
    react(&pool, &ann, ("dune", Reaction::Like)).unwrap();
    react(&pool, &ann, ("heat", Reaction::Love)).unwrap();

    unreact(&pool, &ann, "dune").unwrap();
    unreact(&pool, &ann, "dune").unwrap();

    assert_eq!(said(&pool, &ann), [("heat".to_string(), Reaction::Love)]);
}

#[test]
fn taking_back_not_interested_leaves_a_like_or_a_love_alone() {
    let pool = temp_pool("reactions-undo");
    let ann = viewer(&pool, "ann");
    mark_not_interested(&pool, &ann, "dune").unwrap();
    react(&pool, &ann, ("heat", Reaction::Love)).unwrap();

    unmark_not_interested(&pool, &ann, "dune").unwrap();
    unmark_not_interested(&pool, &ann, "heat").unwrap();

    assert_eq!(said(&pool, &ann), [("heat".to_string(), Reaction::Love)]);
}

#[test]
fn a_viewer_who_is_deleted_takes_their_reactions_with_them() {
    let pool = temp_pool("reactions-cascade");
    let ann = viewer(&pool, "ann");
    react(&pool, &ann, ("dune", Reaction::Love)).unwrap();

    pool.get()
        .unwrap()
        .execute("DELETE FROM users WHERE id = ?1", params![ann])
        .unwrap();

    let left: i64 = pool
        .get()
        .unwrap()
        .query_row("SELECT COUNT(*) FROM reactions", [], |r| r.get(0))
        .unwrap();
    assert_eq!(left, 0);
}
