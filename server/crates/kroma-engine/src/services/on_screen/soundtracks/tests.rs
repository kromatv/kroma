use super::*;
use crate::services::on_screen::test_support::{published, soundtracks_at, NUMBER};
use crate::test_support::{test_state, test_state_with_releases};

fn age(file: &Path, by: Duration) {
    let long_ago = SystemTime::now() - by;
    File::options().append(true).open(file).unwrap().set_modified(long_ago).unwrap();
}

fn soundtracks() -> Vec<u8> {
    let folder = kroma_testing::temp_dir("soundtracks");
    let path = folder.path().join("soundtracks.db");
    soundtracks_at(&path);
    fs::read(path).unwrap()
}

#[test]
fn the_file_is_downloaded_whole_by_a_server_that_has_none() {
    let state = test_state_with_releases(&published(soundtracks(), None));
    assert!(open(&state).unwrap().is_none());

    refresh(&state).unwrap();

    let songs = open(&state).unwrap().unwrap().of(NUMBER).unwrap();
    assert_eq!(songs[0].title, "Mean to Me");
}

#[test]
fn another_file_takes_the_place_of_one_a_week_old() {
    let state = test_state_with_releases(&published(b"another".to_vec(), None));
    fs::write(place(&state), b"kept").unwrap();

    refresh(&state).unwrap();
    let within_the_week = fs::read(place(&state)).unwrap();
    age(&place(&state), ASKED_EVERY);
    refresh(&state).unwrap();

    assert_eq!(within_the_week, b"kept");
    assert_eq!(fs::read(place(&state)).unwrap(), b"another");
}

#[test]
fn a_file_that_is_still_the_one_published_is_good_for_another_week() {
    let state = test_state_with_releases(&published(b"same".to_vec(), None));
    fs::write(place(&state), b"same").unwrap();
    age(&place(&state), ASKED_EVERY * 2);

    refresh(&state).unwrap();

    assert!(is_recent(&place(&state)));
}

#[test]
fn a_download_that_is_not_what_was_published_leaves_the_kept_file() {
    let state = test_state_with_releases(&published(b"broken".to_vec(), Some("0".repeat(64))));
    fs::write(place(&state), b"kept").unwrap();
    age(&place(&state), ASKED_EVERY);

    let refused = refresh(&state).unwrap_err();

    assert!(refused.to_string().contains("checksum"), "{refused}");
    assert_eq!(fs::read(place(&state)).unwrap(), b"kept");
    assert!(!place(&state).with_extension("partial").exists());
}

#[test]
fn nothing_published_is_no_error() {
    let (feed, _) = crate::test_support::serve_bytes(|_| (404, Vec::new()));
    let state = test_state_with_releases(&feed);

    refresh(&state).unwrap();

    assert!(open(&state).unwrap().is_none());
}

#[test]
fn a_server_that_looks_for_no_song_keeps_no_file() {
    let state = test_state();
    fs::write(place(&state), b"kept").unwrap();

    forget(&state);

    assert!(!place(&state).exists());
}
