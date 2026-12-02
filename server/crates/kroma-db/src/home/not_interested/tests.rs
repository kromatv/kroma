use kroma_domain::Permission;

use super::*;
use crate::testing::temp_pool;

fn viewer(pool: &Pool, name: &str) -> String {
    let email = format!("{name}@example.com");
    crate::create_user(pool, &email, name, "hash", &[Permission::Playback])
        .unwrap()
        .id
}

fn titles(pool: &Pool, user_id: &str) -> Vec<String> {
    not_interested(pool, user_id).unwrap().into_iter().map(|(id, _)| id).collect()
}

#[test]
fn a_title_said_twice_is_held_once_and_only_for_the_viewer_who_said_it() {
    let pool = temp_pool("not-interested-once");
    let ann = viewer(&pool, "ann");
    let bob = viewer(&pool, "bob");

    mark_not_interested(&pool, &ann, "dune").unwrap();
    mark_not_interested(&pool, &ann, "dune").unwrap();

    assert_eq!(titles(&pool, &ann), ["dune"]);
    assert!(titles(&pool, &bob).is_empty());
}

#[test]
fn taking_it_back_forgets_the_title_and_twice_changes_nothing() {
    let pool = temp_pool("not-interested-undo");
    let ann = viewer(&pool, "ann");
    mark_not_interested(&pool, &ann, "dune").unwrap();
    mark_not_interested(&pool, &ann, "heat").unwrap();

    unmark_not_interested(&pool, &ann, "dune").unwrap();
    unmark_not_interested(&pool, &ann, "dune").unwrap();

    assert_eq!(titles(&pool, &ann), ["heat"]);
}

#[test]
fn a_viewer_who_is_deleted_takes_their_titles_with_them() {
    let pool = temp_pool("not-interested-cascade");
    let ann = viewer(&pool, "ann");
    mark_not_interested(&pool, &ann, "dune").unwrap();

    pool.get().unwrap().execute("DELETE FROM users WHERE id = ?1", params![ann]).unwrap();

    let left: i64 = pool
        .get()
        .unwrap()
        .query_row("SELECT COUNT(*) FROM not_interested", [], |r| r.get(0))
        .unwrap();
    assert_eq!(left, 0);
}
