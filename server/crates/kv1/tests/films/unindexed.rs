//! Films whose file holds no index, given to a player by one made of them.

use std::sync::Arc;

use crate::support::{Made, PICTURE, film, is_the_same, packets, written};
use kv1::{Film, Index, Unread, Wanted};

const SOUND: &str = "a:0";
const KEPT: [(usize, Wanted); 1] = [(0, Wanted::Kept)];
// Written as it is watched: no index, and no cluster says how long it is.
const LIVE: [&str; 4] = ["-c:a", "eac3", "-live", "1"];

fn index(made: &Made) -> Index {
    let index = Index::of(&made.at, || true).expect("go through the film");
    index.expect("not stopped")
}

#[test]
fn a_film_with_no_index_is_given_whole_by_the_one_made_of_it() {
    let made = film("film.mkv", &LIVE);

    let refused = Film::open(&made.at, &KEPT).err();
    let film = Film::open_by(&index(&made), &made.at, &KEPT).expect("a film read here");
    let showing = film.from(0.0).expect("a showing of it");
    let given = written(&made, &showing);

    assert!(matches!(refused, Some(Unread::Unindexed)));
    is_the_same(&packets(&given, PICTURE), &packets(&made.at, PICTURE));
    is_the_same(&packets(&given, SOUND), &packets(&made.at, SOUND));
}

#[test]
fn the_index_made_of_a_film_says_what_its_own_does() {
    let made = film("film.mkv", &["-c:a", "eac3"]);
    let lasting = |film: Result<Arc<Film>, Unread>| -> Vec<f64> {
        let showing = film.expect("a film read here").from(0.0);
        showing.expect("a showing of it").lasting().collect()
    };

    let own = lasting(Film::open(&made.at, &KEPT));
    let by = lasting(Film::open_by(&index(&made), &made.at, &KEPT));

    assert_eq!(own, by);
}

#[test]
fn a_film_that_can_only_be_begun_at_its_start_has_no_better_index() {
    let slow = [
        "-vf",
        "setpts=4*PTS",
        "-g",
        "9999",
        "-sc_threshold",
        "0",
        "-c:a",
        "aac",
    ];
    let made = film("film.mkv", &slow);

    let refused = Film::open_by(&index(&made), &made.at, &KEPT);

    assert!(matches!(refused, Err(Unread::Unknown(_))));
}

#[test]
fn an_mp4_film_goes_by_its_own_index_whatever_it_is_given() {
    let made = film("film.mp4", &["-c:a", "aac"]);

    let opened = Film::open_by(&Index::default(), &made.at, &KEPT);

    assert!(opened.is_ok());
}

#[test]
fn an_index_is_not_made_of_a_file_of_another_kind() {
    let made = film("film.mp4", &["-c:a", "aac"]);

    let refused = Index::of(&made.at, || true).expect_err("not one of those");

    assert_eq!(
        refused.to_string(),
        "an MP4 file with no index of all of it is not repackaged here"
    );
}
