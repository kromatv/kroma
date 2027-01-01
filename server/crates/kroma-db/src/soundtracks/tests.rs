use kroma_testing::TempDir;

use super::*;

const TWO_FILMS: &str = "
    INSERT INTO songs VALUES (7, 'Mean to Me', 'Annette Hanshaw', 181000, x'0100000002000000');
    INSERT INTO songs VALUES (9, 'Rudy''s Theme', NULL, 64000, x'');
    INSERT INTO film_songs VALUES (1172203, 9), (1172203, 7), (56923, 9);";

fn written(rows: &str) -> (TempDir, Soundtracks) {
    let dir = kroma_testing::temp_dir("soundtracks");
    let path = dir.path().join("soundtracks.db");
    empty_at(&path).execute_batch(rows).unwrap();
    let file = Soundtracks::open(&path).unwrap().unwrap();
    (dir, file)
}

#[test]
fn a_film_has_the_songs_of_its_albums_with_what_they_are_recognised_by() {
    let (_dir, file) = written(TWO_FILMS);

    let songs = file.of("tt1172203").unwrap();

    let first = SoundtrackSong {
        title: "Mean to Me".into(),
        artist: Some("Annette Hanshaw".into()),
        length_ms: 181_000,
        items: vec![1, 2],
    };
    assert_eq!(songs[0], first);
    assert_eq!((songs[1].title.as_str(), songs[1].artist.clone()), ("Rudy's Theme", None));
}

#[test]
fn a_film_nobody_sells_the_music_of_has_no_song() {
    let (_dir, file) = written(TWO_FILMS);

    let unknown = file.of("tt0000001").unwrap();
    let no_number = file.of("nm0000030").unwrap();

    assert_eq!((unknown, no_number), (Vec::new(), Vec::new()));
}

#[test]
fn what_a_film_has_is_told_by_the_same_text_until_it_changes() {
    let (_dir, file) = written(TWO_FILMS);

    let lists = file.lists().unwrap();

    let film = film_number("tt0056923").unwrap();
    assert_eq!((lists[&1_172_203].as_str(), lists[&film].as_str()), ("7,9", "9"));
}

#[test]
fn a_file_of_a_later_format_is_left_alone() {
    let dir = kroma_testing::temp_dir("soundtracks");
    let path = dir.path().join("soundtracks.db");
    empty_at(&path).execute_batch("PRAGMA user_version = 2").unwrap();

    let file = Soundtracks::open(&path).unwrap();

    assert!(file.is_none());
}

#[test]
fn a_file_that_is_missing_is_an_error_and_is_not_made() {
    let dir = kroma_testing::temp_dir("soundtracks");
    let path = dir.path().join("soundtracks.db");

    assert!(Soundtracks::open(&path).is_err());
    assert!(!path.exists());
}
