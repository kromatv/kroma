use super::*;
use crate::db;
use crate::model::flags::{Audience, Flag};
use crate::services::flags::choose;
use crate::services::on_screen::test_support::seed_film_with_a_face;
use crate::state::SharedState;
use crate::test_support::{seed_movie, test_state};

fn film(state: &SharedState) -> MediaItem {
    seed_film_with_a_face(state, "m");
    db::get_item(&state.db, "m").unwrap().unwrap()
}

fn taken(state: &SharedState, item: &MediaItem) -> Vec<u32> {
    let ctx = JobContext::for_test(state.clone());
    let film = Film::open(&ctx, item).unwrap();
    let (_kept, pictures) = film.pictures(&film.seconds).unwrap();
    pictures.iter().map(|picture| picture.second).collect()
}

#[test]
fn a_film_gives_a_picture_every_few_seconds_and_one_for_what_does_not_change() {
    let state = test_state();
    let film = film(&state);

    assert_eq!(taken(&state, &film), [0, 24, 30, 36, 42]);
}

#[test]
fn kv1_finds_the_same_pictures() {
    let state = test_state();
    let film = film(&state);
    choose(&state, Flag::Kv1, &Audience::Everyone);

    assert_eq!(taken(&state, &film), [0, 24, 30, 36, 42]);
}

#[test]
fn a_film_with_no_file_or_no_duration_has_no_picture() {
    let state = test_state();
    seed_movie(&state, "m");
    let unknown = db::get_item(&state.db, "m").unwrap().unwrap();
    let without = MediaItem {
        abs_path: None,
        ..unknown.clone()
    };
    let ctx = JobContext::for_test(state);

    let unknown = Film::open(&ctx, &unknown).err().unwrap();
    let without = Film::open(&ctx, &without).err().unwrap();

    assert_eq!(unknown.to_string(), "unknown duration");
    assert_eq!(without.to_string(), "no media file");
}

#[test]
fn pictures_that_are_called_off_are_an_error() {
    let state = test_state();
    let film = film(&state);
    let ctx = JobContext::cancelled_for_test(state);
    let film = Film::open(&ctx, &film).unwrap();

    assert!(film.pictures(&film.seconds).is_err());
}
