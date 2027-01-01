use super::*;
use crate::db;
use crate::db::soundtracks::Soundtracks;
use crate::services::on_screen::test_support::{seed_film_with_a_song, soundtracks_at, NUMBER};
use crate::state::SharedState;
use crate::test_support::test_state;

fn known() -> Vec<SoundtrackSong> {
    let folder = kroma_testing::temp_dir("soundtracks");
    let path = folder.path().join("soundtracks.db");
    soundtracks_at(&path);
    Soundtracks::open(&path).unwrap().unwrap().of(NUMBER).unwrap()
}

fn film(state: &SharedState) -> MediaItem {
    seed_film_with_a_song(state, "m");
    db::get_item(&state.db, "m").unwrap().unwrap()
}

fn path(film: &MediaItem) -> &Path {
    Path::new(film.abs_path.as_deref().unwrap())
}

#[test]
fn a_song_of_the_soundtrack_is_heard_where_the_film_plays_it() {
    let state = test_state();
    let film = film(&state);

    let heard = heard(&JobContext::for_test(state), (&film, path(&film)), known()).unwrap();

    assert_eq!(heard.len(), 1);
    assert_eq!(heard[0].title, "Mean to Me");
    assert_eq!(heard[0].artist.as_deref(), Some("Annette Hanshaw"));
    assert!(heard[0].start_ms.abs_diff(20_000) < 3_000, "{heard:?}");
    assert!(heard[0].end_ms.abs_diff(80_000) < 3_000, "{heard:?}");
}

#[test]
fn a_film_is_listened_to_once_however_often_its_songs_are_looked_for() {
    let state = test_state();
    let film = film(&state);
    let ctx = JobContext::for_test(state.clone());
    let first = heard(&ctx, (&film, path(&film)), known()).unwrap();
    let kept: Vec<_> = std::fs::read_dir(state.config.data_dir.join(kept::FOLDER))
        .unwrap()
        .collect();

    let again = heard(&ctx, (&film, path(&film)), known()).unwrap();

    assert_eq!((kept.len(), again), (1, first));
}

#[test]
fn a_search_that_is_called_off_is_an_error() {
    let state = test_state();
    let film = film(&state);
    let ctx = JobContext::for_test(state.clone());
    heard(&ctx, (&film, path(&film)), Vec::new()).unwrap();

    let stopped = JobContext::cancelled_for_test(state);
    let called_off = heard(&stopped, (&film, path(&film)), known());

    assert_eq!(called_off.unwrap_err().to_string(), "cancelled");
}
