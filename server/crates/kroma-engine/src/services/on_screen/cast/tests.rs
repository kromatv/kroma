use super::*;
use crate::db;
use crate::db::localize::cast_of;
use crate::services::on_screen::test_support::{faces, seed_film_with_a_face};
use crate::state::SharedState;
use crate::test_support::test_state;

fn film(state: &SharedState) -> (MediaItem, Vec<CastMember>) {
    seed_film_with_a_face(state, "m");
    let item = db::get_item(&state.db, "m").unwrap().unwrap();
    let cast = cast_of(&state.db, &item, "en").unwrap();
    (item, cast)
}

fn reader(faces: &Faces) -> Reader<'_> {
    Reader {
        faces,
        model: faces.model().unwrap(),
    }
}

#[test]
fn only_the_actor_whose_face_is_in_the_film_is_seen_and_for_as_long_as_it_is() {
    let state = test_state();
    let (item, cast) = film(&state);
    let faces = faces();

    let people = seen(&JobContext::for_test(state), (&item, &cast), &reader(&faces)).unwrap();

    let stretch = Stretch {
        start_ms: 21_000,
        end_ms: 45_000,
    };
    assert_eq!(people.len(), 1);
    assert_eq!(people[0].name, "Cary Grant");
    assert_eq!(people[0].seen, [stretch]);
}

#[test]
fn a_cast_with_no_portrait_is_never_seen() {
    let state = test_state();
    let (item, mut cast) = film(&state);
    cast.iter_mut().for_each(|member| member.profile_url = None);
    let faces = faces();

    let people = seen(&JobContext::for_test(state), (&item, &cast), &reader(&faces)).unwrap();

    assert_eq!(people, []);
}

#[test]
fn someone_gone_for_less_than_a_scene_is_still_there_and_back_after_one_is_seen_twice() {
    let stretches = stretches([0, 6, 48, 120].into_iter());

    let bounds: Vec<(u64, u64)> = stretches.iter().map(|one| (one.start_ms, one.end_ms)).collect();
    assert_eq!(bounds, [(0, 51_000), (117_000, 123_000)]);
}

#[test]
fn a_look_that_is_called_off_is_an_error() {
    let state = test_state();
    let (item, cast) = film(&state);
    let faces = faces();

    let stopped = seen(&JobContext::cancelled_for_test(state), (&item, &cast), &reader(&faces));

    assert_eq!(stopped.unwrap_err().to_string(), "cancelled");
}
