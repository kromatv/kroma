use super::*;
use crate::model::flags::Audience;
use crate::services::flags::choose;
use crate::services::on_screen::test_support::{published, seed_film_with_a_song, soundtracks_at};
use crate::test_support::{seed_movie, test_state, test_state_with_releases};

fn turn(state: &SharedState, on: bool) {
    let audience = if on { Audience::Admins } else { Audience::Nobody };
    choose(state, Flag::OnScreen, &audience);
}

fn server() -> SharedState {
    let state = test_state();
    soundtracks_at(&state.config.data_dir.join("soundtracks.db"));
    turn(&state, true);
    state
}

fn names(subjects: Vec<(String, String)>) -> Vec<String> {
    subjects.into_iter().map(|(id, _)| id).collect()
}

#[test]
fn only_a_film_whose_soundtrack_is_known_is_listened_to() {
    let state = server();
    seed_film_with_a_song(&state, "known");
    seed_movie(&state, "unknown");

    let subjects = enumerate(&state).unwrap();

    assert_eq!(names(subjects), ["known"]);
}

#[test]
fn a_film_of_the_demo_has_no_sound_to_listen_to() {
    let state = server();
    seed_film_with_a_song(&state, "m");
    state.sql("UPDATE items SET abs_path = 'demo://m.mkv'; UPDATE files SET abs_path = 'demo://m.mkv'");

    assert_eq!(enumerate(&state).unwrap(), []);
}

#[test]
fn a_film_waits_to_be_heard_again_once_its_file_or_its_soundtrack_changes() {
    let state = test_state();
    seed_movie(&state, "m");
    let signed = |list: &str| {
        let sigs = FileSigs::recorded(&state).unwrap();
        signature(&sigs, "/media/m.mkv", list)
    };
    state.sql("UPDATE files SET size = 20, mtime = 10");
    let (first, same, longer) = (signed("7"), signed("7"), signed("7,9"));

    state.sql("UPDATE files SET mtime = 11");

    assert_eq!(first, same);
    assert_ne!(first, longer);
    assert_ne!(first, signed("7"));
}

#[test]
fn a_server_that_turns_it_off_listens_to_nothing_and_keeps_no_soundtrack() {
    let state = server();
    seed_film_with_a_song(&state, "m");
    turn(&state, false);

    let subjects = enumerate(&state).unwrap();
    let asked_for = process(&JobContext::for_test(state.clone()), "m");

    assert_eq!(subjects, []);
    assert!(soundtracks::open(&state).unwrap().is_none());
    assert!(asked_for.unwrap_err().to_string().contains("turned off"));
}

#[test]
fn a_soundtrack_file_that_cannot_be_had_leaves_nothing_to_do() {
    let state = test_state();
    turn(&state, true);

    assert_eq!(enumerate(&state).unwrap(), []);
}

#[test]
fn the_soundtracks_are_downloaded_before_the_first_film() {
    let folder = kroma_testing::temp_dir("soundtracks");
    let path = folder.path().join("soundtracks.db");
    soundtracks_at(&path);
    let state = test_state_with_releases(&published(std::fs::read(path).unwrap(), None));
    turn(&state, true);
    seed_film_with_a_song(&state, "m");

    let subjects = enumerate(&state).unwrap();

    assert_eq!(names(subjects), ["m"]);
}

#[test]
fn the_songs_of_a_film_are_kept_for_its_file() {
    let state = server();
    seed_film_with_a_song(&state, "m");

    process(&JobContext::for_test(state.clone()), "m").unwrap();

    let songs = crate::db::file_songs(&state.db, "m-f").unwrap().unwrap();
    assert_eq!(songs.len(), 1);
}

#[test]
fn a_title_that_is_gone_or_has_no_file_fails_its_task() {
    let state = server();
    seed_movie(&state, "m");
    state.sql("DELETE FROM files");
    let ctx = JobContext::for_test(state);

    let gone = process(&ctx, "ghost").unwrap_err();
    let empty = process(&ctx, "m").unwrap_err();

    assert!(gone.to_string().contains("no longer exists"), "{gone}");
    assert_eq!(empty.to_string(), "no media file");
}
