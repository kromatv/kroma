//! The sound of a film on one speaker, held against ffmpeg's and the film's clock.

use std::path::Path;

use crate::support::{Made, film, film_with_a_hole, heard_on_one};
use kv1::{Film, Form, Wanted};

const RATE: u32 = 16_000;
const SECOND: usize = RATE as usize;

fn heard(at: &Path) -> Vec<f32> {
    let film = Film::open(at, &[(0, Form::Stereo.into())]).expect("a film read here");
    let speech = film.speech(RATE).expect("sound KV1 reads");
    let mut heard = Vec::new();
    let told = speech.tell(|sound| {
        heard.extend_from_slice(sound);
        true
    });
    told.expect("go through the film");
    heard
}

fn loudest(sound: &[f32]) -> f32 {
    sound
        .iter()
        .fold(0.0, |most, sample| most.max(sample.abs()))
}

#[test]
fn a_film_sounds_on_one_speaker_as_ffmpeg_plays_it() {
    for (name, sound) in [
        ("flac.mkv", &["-c:a", "flac", "-ac", "2"][..]),
        ("six.mkv", &["-c:a", "flac", "-ac", "6"]),
        ("aac.mp4", &["-c:a", "aac", "-aac_pns", "0", "-ac", "2"]),
    ] {
        let Made { at, dir: _dir } = film(name, sound);

        let ours = heard(&at);

        let theirs = heard_on_one(&at, RATE);
        assert!(ours.len().abs_diff(theirs.len()) <= SECOND / 10, "{name}");
        let inside = ours.iter().zip(&theirs).skip(SECOND / 10).take(11 * SECOND);
        let furthest = inside.fold(0.0, |most: f32, (a, b)| most.max((a - b).abs()));
        assert!(furthest < 0.002, "{name} {furthest}");
    }
}

#[test]
fn a_hole_in_the_sound_is_as_long_as_it_is_in_the_film() {
    let made = film_with_a_hole("film.mkv", (4, 6));

    let sound = heard(&made.at);

    let between = |from: f64, until: f64| {
        loudest(&sound[(from * SECOND as f64) as usize..(until * SECOND as f64) as usize])
    };
    assert!(sound.len().abs_diff(12 * SECOND) < SECOND / 10);
    assert!(between(0.1, 3.9) > 0.05);
    assert!(between(4.1, 5.9) < 0.001);
    assert!(between(6.1, 11.9) > 0.05);
}

#[test]
fn who_heard_enough_is_told_nothing_more() {
    let made = film_with_a_hole("film.mkv", (1, 9));
    let film = Film::open(&made.at, &[(0, Form::Stereo.into())]).expect("a film read here");
    for enough in [1, 33, 36] {
        let mut told = 0;

        let speech = film.speech(RATE).expect("sound KV1 reads");
        let stopped = speech.tell(|_| {
            told += 1;
            told < enough
        });

        assert!(stopped.is_ok());
        assert_eq!(told, enough);
    }
}

#[test]
fn sound_that_is_only_ever_kept_is_not_given_on_one_speaker() {
    let made = film("film.mkv", &["-c:a", "aac"]);
    let film = Film::open(&made.at, &[(0, Wanted::Kept)]).expect("a film read here");

    assert!(film.speech(RATE).is_none());
}
