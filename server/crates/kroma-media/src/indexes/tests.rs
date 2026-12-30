use std::sync::atomic::{AtomicU32, Ordering};

use kroma_testing::{TempDir, clip, temp_dir};

use super::*;
use crate::test_support::unindexed;

const KEPT: [(usize, Wanted); 1] = [(0, Wanted::Kept)];

fn kept_in(dir: &TempDir) -> Arc<Indexes> {
    let indexes = Indexes::default();
    indexes.dir.set(dir.path().join("indexes")).unwrap();
    Arc::new(indexes)
}

fn written(dir: &TempDir) -> usize {
    fs::read_dir(dir.path().join("indexes")).map_or(0, Iterator::count)
}

fn wait_for(indexes: &Indexes) {
    while !locked(&indexes.under_way).is_empty() {
        thread::sleep(Duration::from_millis(5));
    }
}

fn is_unindexed(opened: &Result<Arc<Film>, Unread>) -> bool {
    matches!(opened, Err(Unread::Unindexed))
}

#[test]
fn a_film_with_no_index_is_opened_once_it_was_gone_through() {
    let dir = temp_dir("indexes-behind");
    let film = unindexed(&clip(dir.path()));
    let indexes = kept_in(&dir);

    let at_first = indexes.open(&film, &KEPT);
    wait_for(&indexes);
    let after = indexes.open(&film, &KEPT);

    assert!(is_unindexed(&at_first));
    assert!(after.is_ok());
    assert_eq!(written(&dir), 1);
}

#[test]
fn a_film_opened_twice_is_gone_through_once() {
    let dir = temp_dir("indexes-twice");
    let film = unindexed(&clip(dir.path()));
    let indexes = kept_in(&dir);
    let turn = locked(&indexes.turn);

    let opened = [indexes.open(&film, &KEPT), indexes.open(&film, &KEPT)];
    let under_way = locked(&indexes.under_way).len();
    drop(turn);
    wait_for(&indexes);

    assert!(opened.iter().all(is_unindexed));
    assert_eq!(under_way, 1);
    assert_eq!(written(&dir), 1);
}

#[test]
fn a_film_is_gone_through_first_for_who_waits_for_it() {
    let dir = temp_dir("indexes-first");
    let film = unindexed(&clip(dir.path()));

    let opened = Arc::new(Indexes::default()).open_made(&film, &KEPT, &|| true);

    assert!(opened.is_ok());
}

#[test]
fn a_film_with_an_index_needs_none() {
    let dir = temp_dir("indexes-none");
    let film = clip(dir.path());
    let indexes = kept_in(&dir);

    let opened = (indexes.open(&film, &KEPT), indexes.open_made(&film, &KEPT, &|| true));

    assert!(matches!(opened, (Ok(_), Ok(_))));
    assert_eq!(written(&dir), 0);
}

#[test]
fn an_index_is_read_again_after_a_start_until_its_film_is_another() {
    let dir = temp_dir("indexes-again");
    let film = unindexed(&clip(dir.path()));
    kept_in(&dir).open_made(&film, &KEPT, &|| true).unwrap();
    let again = kept_in(&dir);

    let same = again.known(&film);
    let longer = [fs::read(&film).unwrap(), vec![0; 9]].concat();
    fs::write(&film, longer).unwrap();
    let another = (again.known(&film), kept_in(&dir).known(&film));

    assert!(same.is_some());
    assert_eq!(another, (None, None));
}

#[test]
fn going_through_a_film_can_be_called_off() {
    let dir = temp_dir("indexes-called-off");
    let film = unindexed(&clip(dir.path()));
    let indexes = kept_in(&dir);
    let asked = AtomicU32::new(0);

    let opened = indexes.open_made(&film, &KEPT, &|| asked.fetch_add(1, Ordering::Relaxed) < 3);

    assert!(is_unindexed(&opened));
    assert_eq!((written(&dir), indexes.known(&film)), (0, None));
}

#[test]
fn a_film_nothing_can_be_done_for_is_gone_through_once() {
    let dir = temp_dir("indexes-never");
    let film = dir.path().join("film.mp4");
    let made = std::process::Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-y"])
        .args(crate::input::generated("testsrc=size=64x36:rate=5:duration=40"))
        .args(["-c:v", "libx264", "-g", "9999", "-sc_threshold", "0"])
        .arg(&film)
        .status()
        .unwrap();
    let indexes = kept_in(&dir);

    let refused = indexes.open_made(&film, &[], &|| true);
    let again = indexes.open(&film, &[]);

    assert!(made.success());
    assert!(matches!((refused, again), (Err(Unread::Unknown(_)), Err(Unread::Unknown(_)))));
    assert!(locked(&indexes.under_way).is_empty());
}

#[test]
fn a_film_is_gone_through_unhurried() {
    let long_ago = Instant::now().checked_sub(Duration::from_secs(1)).unwrap();
    let goes_on = unhurried(long_ago);
    let begun = Instant::now();

    let both = (goes_on(), goes_on());

    assert_eq!(both, (true, true));
    assert!(begun.elapsed() >= Duration::from_millis(40));
}
