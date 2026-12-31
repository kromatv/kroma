//! What a film sounds like, as KV1 and ffmpeg each play it for two speakers.

use std::path::Path;
use std::process::Command;

use crate::support::film;
use kv1::{Film, Form, Wanted};

const RATE: usize = 48_000;
const SPEAKERS: usize = 2;
const A_BIT: u32 = 3;
// Where AAC only says how loud its noise is, each reader makes some of its own.
const AAC_WITHOUT_NOISE: &[&str] = &["-c:a", "aac", "-aac_pns", "0", "-ac", "2"];

fn heard(at: &Path, from: f64) -> Vec<i16> {
    let film = Film::open(at, &[(0, Form::Stereo.into())]).expect("a film read here");
    let listening = film.listen(from).expect("sound KV1 reads");
    assert_eq!(listening.rate() as usize, RATE);
    let mut heard = Vec::new();
    let told = listening.tell(|sound| {
        heard.extend_from_slice(sound);
        true
    });
    told.expect("go through the film");
    heard
}

fn heard_by_ffmpeg(at: &Path) -> Vec<i16> {
    let ran = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(at)
        .args(["-vn", "-ac", "2", "-f", "s16le", "-"])
        .output()
        .expect("run ffmpeg");
    let (samples, _) = ran.stdout.as_chunks();
    samples.iter().copied().map(i16::from_le_bytes).collect()
}

#[test]
fn a_film_sounds_as_ffmpeg_plays_it() {
    for (name, sound) in [
        ("film.mkv", &["-c:a", "ac3", "-ac", "2"][..]),
        ("plus.mkv", &["-c:a", "eac3", "-ac", "2"]),
        ("flac.mkv", &["-c:a", "flac", "-ac", "2"]),
        ("aac.mp4", AAC_WITHOUT_NOISE),
    ] {
        let made = film(name, sound);

        let ours = heard(&made.at, 0.0);

        let theirs = heard_by_ffmpeg(&made.at);
        assert!(ours.len().abs_diff(theirs.len()) <= RATE / 10, "{name}");
        let furthest = ours.iter().zip(&theirs).map(|(a, b)| a.abs_diff(*b)).max();
        assert!(u32::from(furthest.unwrap()) <= A_BIT, "{name} {furthest:?}");
    }
}

#[test]
fn a_film_is_heard_from_the_very_sample_that_was_asked_for() {
    const ACROSS_THE_PICTURES: [&str; 4] = ["-frame_size", "4096", "-bf", "0"];
    let sound = [&["-c:a", "flac", "-ac", "2"][..], &ACROSS_THE_PICTURES].concat();
    let made = film("film.mkv", &sound);
    let all = heard(&made.at, 0.0);

    for from in [2.4, 4.8, 4.801, 11.5] {
        let after = heard(&made.at, from);

        let before = (from * RATE as f64) as usize * SPEAKERS;
        assert!(after == all[before..], "from {from}");
    }
    assert!(heard(&made.at, 60.0).is_empty());
}

#[test]
fn a_listener_who_heard_enough_is_told_nothing_more() {
    let made = film("film.mkv", &["-c:a", "ac3"]);
    let film = Film::open(&made.at, &[(0, Wanted::Kept)]).expect("a film read here");
    let mut told = 0;

    let listening = film.listen(1.0).expect("sound KV1 reads");
    let stopped = listening.tell(|_| {
        told += 1;
        told < 3
    });

    assert!(stopped.is_ok());
    assert_eq!(told, 3);
}

#[test]
fn sound_that_is_only_ever_kept_is_not_listened_to() {
    let made = film("film.mkv", &["-c:a", "aac"]);
    let film = Film::open(&made.at, &[(0, Wanted::Kept)]).expect("a film read here");

    assert!(film.listen(0.0).is_none());
}
