use kroma_domain::Permission;

use super::*;
use crate::testing::{temp_pool, TempPool};

fn cinema(tag: &str) -> TempPool {
    let pool = temp_pool(tag);
    pool.get()
        .unwrap()
        .execute_batch(
            "INSERT INTO libraries (id, name, path, kind, added_at) \
                 VALUES ('films', 'Films', '/films', 'movies', 't'); \
             INSERT INTO items (id, title, kind, container, library, added_at) \
                 VALUES ('dune', 'Dune', 'movie', 'mkv', 'films', 't'), \
                        ('heat', 'Heat', 'movie', 'mkv', 'films', 't');",
        )
        .unwrap();
    pool
}

fn viewer(pool: &Pool, name: &str) -> String {
    let email = format!("{name}@example.com");
    crate::create_user(pool, &email, name, "hash", &[Permission::Playback])
        .unwrap()
        .id
}

fn asked_at(pool: &Pool, item_id: &str, at: i64) {
    pool.get()
        .unwrap()
        .execute(
            "UPDATE small_downloads SET at = ?2 WHERE item_id = ?1",
            params![item_id, at],
        )
        .unwrap();
}

#[test]
fn the_title_waited_for_the_longest_is_the_next_one_made() {
    let pool = cinema("small-next");
    let ann = viewer(&pool, "ann");
    ask(&pool, "dune", &ann).unwrap();
    ask(&pool, "heat", &ann).unwrap();
    asked_at(&pool, "heat", 1);

    let anew = ask(&pool, "heat", &ann).unwrap();

    assert!(!anew);
    assert_eq!(next(&pool).unwrap().as_deref(), Some("heat"));
}

#[test]
fn a_title_is_wanted_until_the_last_account_gives_it_up() {
    let pool = cinema("small-give-up");
    let (ann, bob) = (viewer(&pool, "ann"), viewer(&pool, "bob"));
    ask(&pool, "dune", &ann).unwrap();
    ask(&pool, "dune", &bob).unwrap();

    give_up(&pool, "dune", &ann).unwrap();
    let with_one_left = is_wanted(&pool, "dune").unwrap();
    give_up(&pool, "dune", &bob).unwrap();

    assert!(with_one_left);
    assert!(!is_wanted(&pool, "dune").unwrap());
    assert_eq!(next(&pool).unwrap(), None);
}

#[test]
fn settling_a_title_names_who_waited_and_leaves_the_others_waiting() {
    let pool = cinema("small-settle");
    let (ann, bob) = (viewer(&pool, "ann"), viewer(&pool, "bob"));
    ask(&pool, "dune", &bob).unwrap();
    asked_at(&pool, "dune", 1);
    ask(&pool, "dune", &ann).unwrap();
    ask(&pool, "heat", &ann).unwrap();

    let waited = settle(&pool, "dune").unwrap();

    assert_eq!(waited, [bob, ann]);
    assert!(settle(&pool, "dune").unwrap().is_empty());
    assert_eq!(next(&pool).unwrap().as_deref(), Some("heat"));
}
