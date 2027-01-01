use super::*;
use crate::model::flags::Audience;
use crate::point::Point;
use crate::services::flags::choose;
use crate::services::on_screen::faces::POINT;
use crate::services::on_screen::test_support::{faces, seed_film_with_a_face};
use crate::test_support::{seed_movie, test_state, test_state_with_service};

fn turned(state: SharedState, audience: &Audience) -> SharedState {
    choose(&state, Flag::OnScreen, audience);
    state
}

fn server() -> SharedState {
    turned(test_state_with_service(faces()), &Audience::Admins)
}

fn names(subjects: Vec<(String, String)>) -> Vec<String> {
    subjects.into_iter().map(|(id, _)| id).collect()
}

#[test]
fn only_a_film_whose_cast_has_a_portrait_here_is_looked_at() {
    let state = server();
    seed_film_with_a_face(&state, "known");
    seed_movie(&state, "unknown");
    state.sql("UPDATE files SET duration_ms = 48000");

    let subjects = enumerate(&state).unwrap();

    assert_eq!(names(subjects), ["known"]);
}

#[test]
fn a_film_of_the_demo_or_of_no_known_duration_has_no_picture_to_look_at() {
    let state = server();
    seed_film_with_a_face(&state, "demo");
    seed_film_with_a_face(&state, "new");
    state.sql("UPDATE files SET abs_path = 'demo://m.mkv' WHERE item_id = 'demo'");
    state.sql("UPDATE files SET duration_ms = NULL WHERE item_id = 'new'");

    assert_eq!(enumerate(&state).unwrap(), []);
}

#[test]
fn nothing_is_looked_at_with_no_module_or_while_it_is_off() {
    let without = turned(test_state(), &Audience::Admins);
    let off = turned(test_state_with_service(faces()), &Audience::Nobody);
    seed_film_with_a_face(&without, "m");
    seed_film_with_a_face(&off, "m");

    let asked_without = process(&JobContext::for_test(without.clone()), "m").unwrap_err();
    let asked_off = process(&JobContext::for_test(off.clone()), "m").unwrap_err();

    assert_eq!(enumerate(&without).unwrap(), []);
    assert_eq!(enumerate(&off).unwrap(), []);
    assert_eq!(asked_without.to_string(), "nothing reads faces");
    assert_eq!(asked_off.to_string(), "the faces of a film are turned off");
}

#[test]
fn a_film_waits_while_the_module_that_reads_faces_is_gone() {
    let silent = Faces::new(Point::stub(POINT, |_, _| None));
    let state = turned(test_state_with_service(silent), &Audience::Admins);
    seed_film_with_a_face(&state, "m");

    let asked = process(&JobContext::for_test(state.clone()), "m").unwrap_err();

    assert_eq!(enumerate(&state).unwrap(), []);
    assert_eq!(asked.to_string(), "no module reads faces");
}

#[test]
fn a_film_is_looked_at_again_once_its_file_or_its_cast_changes() {
    let state = server();
    seed_film_with_a_face(&state, "m");
    let signed = || enumerate(&state).unwrap();
    let (first, same) = (signed(), signed());

    state.sql("UPDATE files SET mtime = 11, size = 20");
    let replaced = signed();
    state.sql("UPDATE metadata_core SET cast_json = replace(cast_json, 'Cary Grant', 'James Coburn')");
    let recast = signed();

    assert_eq!(first, same);
    assert_eq!([&first, &replaced, &recast].map(Vec::len), [1, 1, 1]);
    assert_ne!(first, replaced);
    assert_ne!(replaced, recast);
}

#[test]
fn the_cast_of_a_series_is_read_once_for_a_season() {
    let state = server();
    seed_film_with_a_face(&state, "m");
    let film = crate::db::get_item(&state.db, "m").unwrap().unwrap();
    let mut casts = Casts::default();
    let first = casts.of(&state, &film).unwrap();
    state.sql("DELETE FROM metadata_core");

    let again = casts.of(&state, &film).unwrap();

    assert_eq!(first.as_deref(), Some("Audrey Hepburn|Cary Grant"));
    assert_eq!(again, first);
}

#[test]
fn who_is_seen_in_a_film_is_kept_for_its_file() {
    let state = server();
    seed_film_with_a_face(&state, "m");

    process(&JobContext::for_test(state.clone()), "m").unwrap();

    let people = crate::db::file_cast(&state.db, "m-f").unwrap().unwrap();
    assert_eq!(people.len(), 1);
    assert_eq!(people[0].name, "Cary Grant");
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
