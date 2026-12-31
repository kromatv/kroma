//! How loud films are, as KV1 and ffmpeg each tell it.

use std::cell::Cell;
use std::path::Path;
use std::process::Command;

use crate::support::film;
use kv1::{Film, Form, Loudness, Wanted};

const NEAR: f64 = 0.15;

fn told(at: &Path, wanted: Wanted) -> Option<Loudness> {
    let film = Film::open(at, &[(0, wanted)]).expect("a film read here");
    film.loudness(|| true).expect("go through the film")
}

fn told_by_ffmpeg(at: &Path) -> Vec<f64> {
    let ran = Command::new("ffmpeg")
        .args(["-hide_banner", "-nostats", "-nostdin", "-i"])
        .arg(at)
        .args(["-map", "0:a:0", "-af", "ebur128=peak=true:framelog=verbose"])
        .args(["-f", "null", "-"])
        .output()
        .expect("run ffmpeg");
    let said = String::from_utf8_lossy(&ran.stderr).into_owned();
    let value = |line: &str| line.split_whitespace().nth(1)?.parse().ok();
    said.lines()
        .map(str::trim)
        .filter(|line| {
            ["I:", "LRA:", "Peak:"]
                .iter()
                .any(|key| line.starts_with(key))
        })
        .filter_map(value)
        .collect()
}

#[test]
fn a_film_is_as_loud_as_ffmpeg_says() {
    const LOUDER_THEN_QUIET: [&str; 2] = ["-af", "volume='if(lt(t,6),4,0.5)':eval=frame"];
    for (name, sound) in [
        ("film.mkv", ["-c:a", "eac3", "-ac", "6"]),
        ("film.mp4", ["-c:a", "ac3", "-ac", "2"]),
        ("mono.mkv", ["-c:a", "flac", "-ac", "1"]),
        ("aac.mp4", ["-c:a", "aac", "-ac", "6"]),
    ] {
        let made = film(name, &[&LOUDER_THEN_QUIET[..], &sound].concat());

        let loudness = told(&made.at, Form::Stereo.into()).expect("sound KV1 reads");

        let ours = [loudness.all, loudness.range, loudness.peak];
        let theirs = told_by_ffmpeg(&made.at);
        assert_eq!(theirs.len(), ours.len());
        for (ours, theirs) in ours.iter().zip(&theirs) {
            assert!(
                (ours - theirs).abs() < NEAR,
                "{name} {loudness:?} {theirs:?}"
            );
        }
    }
}

#[test]
fn sound_that_is_only_ever_kept_is_not_measured() {
    let made = film("film.mkv", &["-c:a", "aac"]);

    assert_eq!(told(&made.at, Wanted::Kept), None);
}

#[test]
fn a_film_is_gone_through_no_further_once_it_is_called_off() {
    let made = film("film.mkv", &["-c:a", "ac3"]);
    let film = Film::open(&made.at, &[(0, Wanted::Kept)]).expect("a film read here");
    let asked = Cell::new(0);

    let loudness = film.loudness(|| asked.replace(asked.get() + 1) < 1);

    assert_eq!(loudness.expect("read what there was time for"), None);
    assert_eq!(asked.get(), 2);
}
