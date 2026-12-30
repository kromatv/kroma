use std::path::Path;
use std::sync::mpsc::{self, RecvTimeoutError};
use std::time::Duration;

use notify::{ErrorKind, WatcherKind};
use serde_json::json;

use super::watched::{unless_full, Watched};
use super::{is_taken, signature, trigger_if_changed, watch_interval, woken};
use crate::services::jobs::TriggerError;
use crate::services::scan::scan_all;
use crate::services::settings::{library_defs, LibraryDef};
use crate::test_support::{test_state, test_state_reading};

fn library(root: &Path) -> Vec<LibraryDef> {
    vec![LibraryDef {
        id: "series".into(),
        name: "Series".into(),
        kind: "shows".into(),
        folders: vec![root.to_string_lossy().into_owned()],
        auto_scan: true,
        languages: Default::default(),
    }]
}

fn put(root: &Path, rel: &str, bytes: &[u8]) {
    let path = root.join(rel);
    std::fs::create_dir_all(path.parent().unwrap()).unwrap();
    std::fs::write(path, bytes).unwrap();
}

fn signed(root: &Path) -> u64 {
    signature(&scan_all(&library(root)))
}

#[test]
fn the_same_files_sign_the_same_on_every_walk() {
    let root = kroma_testing::temp_dir("watch-same");
    put(root.path(), "Show/Season 1/Show S01E01.mkv", b"one");
    put(root.path(), "Show/Season 1/Show S01E02.mkv", b"two!");

    let first = signed(root.path());

    assert_eq!(signed(root.path()), first);
}

#[test]
fn a_file_moved_to_another_folder_changes_the_signature() {
    let root = kroma_testing::temp_dir("watch-moved");
    put(
        root.path(),
        "New Name (2022)/Season 03/Show S03E01.mkv",
        b"episode",
    );
    let before = signed(root.path());

    std::fs::create_dir_all(root.path().join("Show/Season 3")).unwrap();
    std::fs::rename(
        root.path()
            .join("New Name (2022)/Season 03/Show S03E01.mkv"),
        root.path().join("Show/Season 3/Show S03E01.mkv"),
    )
    .unwrap();

    assert_ne!(signed(root.path()), before);
}

#[test]
fn two_files_trading_names_change_the_signature() {
    let root = kroma_testing::temp_dir("watch-swapped");
    put(root.path(), "Show/Season 1/Show S01E01.mkv", b"first");
    put(
        root.path(),
        "Show/Season 1/Show S01E02.mkv",
        b"second episode",
    );
    let before = signed(root.path());
    let dir = root.path().join("Show/Season 1");

    std::fs::rename(dir.join("Show S01E01.mkv"), dir.join("swap.mkv")).unwrap();
    std::fs::rename(dir.join("Show S01E02.mkv"), dir.join("Show S01E01.mkv")).unwrap();
    std::fs::rename(dir.join("swap.mkv"), dir.join("Show S01E02.mkv")).unwrap();

    assert_ne!(signed(root.path()), before);
}

#[test]
fn a_poster_put_beside_a_show_changes_the_signature() {
    let root = kroma_testing::temp_dir("watch-poster");
    put(root.path(), "Show/Season 1/Show S01E01.mkv", b"one");
    let before = signed(root.path());

    put(root.path(), "Show/poster.jpg", b"poster");

    assert_ne!(signed(root.path()), before);
}

#[test]
fn an_nfo_put_beside_a_show_or_edited_changes_the_signature() {
    let root = kroma_testing::temp_dir("watch-nfo");
    put(root.path(), "Show/Season 1/Show S01E01.mkv", b"one");
    let before = signed(root.path());

    put(root.path(), "Show/tvshow.nfo", b"<tvshow/>");
    let put_beside = signed(root.path());
    let nfo = std::fs::File::options()
        .write(true)
        .open(root.path().join("Show/tvshow.nfo"))
        .unwrap();
    nfo.set_modified(std::time::UNIX_EPOCH).unwrap();

    assert_ne!(put_beside, before);
    assert_ne!(signed(root.path()), put_beside);
}

fn watching(root: &Path) -> Watched {
    let watched = Watched::start(vec![root.to_path_buf()]);
    assert!(watched.fs_events());
    watched
}

fn stays_asleep(watched: &Watched) -> bool {
    watched.rx.recv_timeout(Duration::from_millis(500)) == Err(RecvTimeoutError::Timeout)
}

fn wakes(watched: &Watched) -> bool {
    watched.rx.recv_timeout(Duration::from_secs(5)).is_ok()
}

#[test]
fn walking_the_library_or_reading_a_video_does_not_wake_the_watcher() {
    let root = kroma_testing::temp_dir("watch-own-walk");
    put(root.path(), "Show/Season 1/Show S01E01.mkv", b"one");
    put(root.path(), "Show/tvshow.nfo", b"<tvshow/>");
    let watched = watching(root.path());

    signed(root.path());
    std::fs::read(root.path().join("Show/Season 1/Show S01E01.mkv")).unwrap();

    assert!(stays_asleep(&watched));
}

#[test]
fn a_file_added_to_a_watched_folder_wakes_the_watcher() {
    let root = kroma_testing::temp_dir("watch-added");
    put(root.path(), "Show/Season 1/Show S01E01.mkv", b"one");
    let watched = watching(root.path());

    put(root.path(), "Show/Season 1/Show S01E02.mkv", b"two");

    assert!(wakes(&watched));
}

#[test]
fn a_file_the_nas_writes_in_its_eadir_folder_does_not_wake_the_watcher() {
    let root = kroma_testing::temp_dir("watch-eadir");
    put(
        root.path(),
        "Show/Season 1/@eaDir/Show S01E01.mkv/SYNOVIDEO_VIDEO_SCREENSHOT.jpg",
        b"jpg",
    );
    let watched = watching(root.path());

    put(
        root.path(),
        "Show/Season 1/@eaDir/Show S01E01.mkv/SYNOINDEX_MEDIA_INFO",
        b"info",
    );

    assert!(stays_asleep(&watched));
}

#[test]
fn a_file_added_to_a_folder_made_after_the_watcher_started_wakes_it() {
    for system in [WatcherKind::Inotify, WatcherKind::Fsevent] {
        let root = kroma_testing::temp_dir("watch-new-folder");
        let mut watched = Watched::start_on(system, vec![root.path().to_path_buf()]);
        std::fs::create_dir_all(root.path().join("New Show/Season 1")).unwrap();
        while !stays_asleep(&watched) {}

        watched.refresh();
        put(root.path(), "New Show/Season 1/New Show S01E01.mkv", b"one");

        assert!(wakes(&watched), "{system:?}");
    }
}

#[test]
fn only_a_system_out_of_watches_leaves_the_folders_that_follow_unwatched() {
    let refused = |kind| unless_full(Err(notify::Error::new(kind)));

    assert!(refused(ErrorKind::MaxFilesWatch).is_err());
    assert!(refused(ErrorKind::PathNotFound).is_ok());
}

#[tokio::test]
async fn a_change_of_the_files_is_taken_once_and_only_while_the_watch_is_on() {
    let root = kroma_testing::temp_dir("watch-taken");
    put(root.path(), "Film (2020).mkv", b"film");
    let state = test_state_reading(root.path());
    let set = |on: bool| {
        let changed = [("watchAutoScan".to_string(), json!(on))].into();
        state.settings.set_patch(&state.db, changed);
    };
    let mut last = 0;

    set(false);
    trigger_if_changed(&state, &mut last);
    assert_eq!(last, 0);

    set(true);
    trigger_if_changed(&state, &mut last);
    assert_ne!(last, 0);
}

#[tokio::test]
async fn files_that_are_as_they_were_start_no_job() {
    let root = kroma_testing::temp_dir("watch-unchanged");
    put(root.path(), "Film (2020).mkv", b"film");
    let state = test_state_reading(root.path());
    let defs = library_defs(&state.settings, &state.config).unwrap();

    trigger_if_changed(&state, &mut signature(&scan_all(&defs)));

    assert_eq!(state.jobs.running_count(), 0);
}

#[tokio::test]
async fn a_library_list_that_cannot_be_read_is_no_change_of_the_files() {
    let state = test_state();
    let unreadable = json!([{ "name": "Films" }]);
    crate::db::settings_set(&state.db, "libraries", &unreadable).unwrap();
    state.settings.reload(&state.db);
    let mut last = 1;

    trigger_if_changed(&state, &mut last);

    assert_eq!(last, 1);
}

#[tokio::test]
async fn a_change_made_while_the_library_is_being_scanned_is_not_taken() {
    let root = kroma_testing::temp_dir("watch-busy");
    put(root.path(), "Film (2020).mkv", b"film");
    let state = test_state_reading(root.path());
    let holds_the_scan_up = state.db.get().unwrap();
    holds_the_scan_up.execute_batch("BEGIN IMMEDIATE").unwrap();
    let mut last = 0;
    trigger_if_changed(&state, &mut last);
    let taken = last;

    put(root.path(), "Film (2021).mkv", b"film");
    trigger_if_changed(&state, &mut last);

    holds_the_scan_up.execute_batch("ROLLBACK").unwrap();
    assert_ne!(taken, 0);
    assert_eq!(last, taken);
}

#[test]
fn a_change_seen_while_its_jobs_run_waits_for_the_next_tick() {
    let started = || Ok("run".to_string());
    let (busy, unknown) = (
        Err(TriggerError::AlreadyRunning),
        Err(TriggerError::Unknown),
    );

    assert!(!is_taken(std::slice::from_ref(&busy)));
    assert!(!is_taken(&[unknown.clone(), busy.clone()]));
    assert!(is_taken(&[busy, started()]));
    assert!(is_taken(&[unknown]));
    assert!(is_taken(&[]));
}

#[test]
fn the_loop_wakes_for_an_event_or_a_tick_and_ends_with_the_watcher() {
    let (events, heard) = mpsc::channel();
    let tick = Duration::from_millis(1);

    assert!(woken(&heard, tick));
    events.send(()).unwrap();
    assert!(woken(&heard, Duration::ZERO));
    drop(events);
    assert!(!woken(&heard, Duration::ZERO));
    assert!(!woken(&heard, tick));
}

#[test]
fn the_tick_follows_the_setting_and_a_negative_one_leaves_it_to_the_default() {
    let state = test_state();
    let every = |secs: i64| {
        let changed = [("watchIntervalSecs".to_string(), json!(secs))].into();
        state.settings.set_patch(&state.db, changed);
        watch_interval(&state).as_secs()
    };

    assert_eq!([every(-1), every(0), every(60)], [300, 0, 60]);
}
