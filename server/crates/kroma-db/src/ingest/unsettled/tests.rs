use super::*;
use crate::ingest::test_support::*;
use crate::{finish_sync, sync_all, sync_batch, ScanBatch, WalkEnd};
use kroma_domain::MediaItem;

fn write_episode(p: &Pool, show_id: &str, episode_id: &str) -> usize {
    let episodes = [episode(episode_id, show_id, 1)];
    let items: Vec<&MediaItem> = episodes.iter().collect();
    sync_batch(
        p,
        &ScanBatch {
            library: &lib("lib"),
            shows: &[&show(show_id, "lib")],
            items: &items,
            mtimes: &mtimes_of(&episodes, 100),
        },
    )
    .unwrap()
}

fn shows(ids: &[&str]) -> HashSet<String> {
    ids.iter().map(|id| (*id).to_string()).collect()
}

fn unsettled(p: &Pool) -> Vec<String> {
    let mut shows: Vec<String> = unsettled_shows(p).unwrap().into_iter().collect();
    shows.sort();
    shows
}

#[test]
fn a_show_whose_episode_a_batch_wrote_stays_unsettled_until_a_walk_ends() {
    let p = pool();

    write_episode(&p, "s1", "e1");
    let rewritten = write_episode(&p, "s1", "e1");
    write_episode(&p, "s2", "e2");

    assert_eq!(rewritten, 0);
    assert_eq!(unsettled(&p), ["s1", "s2"]);

    finish_sync(
        &p,
        &WalkEnd {
            libraries: &[lib("lib")],
            items: &[episode("e1", "s1", 1), episode("e2", "s2", 1)],
            unread: &HashSet::new(),
            settled: &shows(&["s1", "s2"]),
        },
    )
    .unwrap();

    assert!(unsettled(&p).is_empty());

    write_episode(&p, "s1", "e1");

    assert!(unsettled(&p).is_empty(), "the batch wrote nothing new");
}

#[test]
fn a_walk_that_ends_settles_only_the_shows_it_took() {
    let p = pool();
    write_episode(&p, "s1", "e1");
    write_episode(&p, "s2", "e2");
    let walked = [episode("e1", "s1", 1), episode("e2", "s2", 1)];

    finish_sync(
        &p,
        &WalkEnd {
            libraries: &[lib("lib")],
            items: &walked,
            unread: &HashSet::new(),
            settled: &shows(&["s1", "gone"]),
        },
    )
    .unwrap();

    assert_eq!(unsettled(&p), ["s2"]);
}

#[test]
fn a_batch_that_writes_no_episode_leaves_no_show_unsettled() {
    let p = pool();
    let films = [movie(
        "m1",
        "Dune",
        "lib",
        vec![file("f1", "/media/m1.mkv", false)],
    )];
    let items: Vec<&MediaItem> = films.iter().collect();

    sync_batch(
        &p,
        &ScanBatch {
            library: &lib("lib"),
            shows: &[],
            items: &items,
            mtimes: &mtimes_of(&films, 100),
        },
    )
    .unwrap();

    assert!(unsettled(&p).is_empty());
}

#[test]
fn a_whole_sync_settles_what_an_earlier_batch_left() {
    let p = pool();
    write_episode(&p, "s1", "e1");
    let episodes = vec![episode("e1", "s1", 1)];

    sync_all(
        &p,
        &[lib("lib")],
        &[show("s1", "lib")],
        &episodes,
        &mtimes_of(&episodes, 100),
    )
    .unwrap();

    assert!(unsettled(&p).is_empty());
}

#[test]
fn a_stored_list_that_does_not_parse_reads_as_no_show() {
    let p = pool();
    crate::settings_set(
        &p,
        UNSETTLED_SHOWS_KEY,
        &serde_json::json!({"not": "a list"}),
    )
    .unwrap();

    assert!(unsettled(&p).is_empty());

    write_episode(&p, "s1", "e1");

    assert_eq!(unsettled(&p), ["s1"]);
}

#[test]
fn shows_a_finished_walk_settled_can_be_left_unsettled_again() {
    let p = pool();
    write_episode(&p, "s1", "e1");
    finish_sync(
        &p,
        &WalkEnd {
            libraries: &[lib("lib")],
            items: &[episode("e1", "s1", 1)],
            unread: &HashSet::new(),
            settled: &shows(&["s1"]),
        },
    )
    .unwrap();
    let settled = unsettled(&p);

    unsettle_shows(&p, &shows(&["s1", "s2"])).unwrap();

    assert!(settled.is_empty());
    assert_eq!(unsettled(&p), ["s1", "s2"]);
}

#[test]
fn a_show_that_cannot_be_noted_is_an_error() {
    let p = pool();
    p.sql("CREATE TRIGGER full BEFORE INSERT ON settings BEGIN SELECT RAISE(ABORT, 'full'); END");
    let mut conn = p.get().unwrap();

    let noted = note_unsettled(&conn.transaction().unwrap(), &BTreeSet::from(["s1"]));

    assert!(noted.is_err());
}
