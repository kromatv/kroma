//! Pictures picked out of films ffmpeg made, for a sheet of them.

use std::path::{Path, PathBuf};
use std::process::Command;

use kv1::{Film, Stills};

use crate::support::{Made, PICTURE, film, packets};

const MUTE: &[&str] = &["-an"];

fn stills_of(at: &Path, moments: &[f64]) -> Stills {
    let film = Film::open(at, &[]).expect("open the film");
    film.stills(moments.iter().copied())
}

fn kept(made: &Made, stills: &Stills) -> PathBuf {
    let mut given = stills.init();
    for index in 0..stills.len() {
        given.extend(stills.still(index).expect("read a picture").expect("one"));
    }
    let kept = made.dir.path().join("stills.mp4");
    std::fs::write(&kept, given).expect("keep what is given");
    kept
}

// What each picture of the film at `at` looks like.
fn drawn(at: &Path) -> Vec<String> {
    let told = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(at)
        .args(["-fps_mode", "passthrough", "-f", "framemd5", "-"])
        .output()
        .expect("run ffmpeg");
    let told = String::from_utf8(told.stdout).expect("text");
    let looks = |line: &str| line.rsplit(',').next().map(str::to_owned);
    let pictures = told.lines().filter(|line| !line.starts_with('#'));
    pictures.filter_map(looks).collect()
}

#[test]
fn each_is_the_last_picture_by_then_that_stands_alone() {
    for name in ["film.mkv", "film.mp4"] {
        let made = film(name, MUTE);
        let stills = stills_of(&made.at, &[0.0, 2.3, 4.9, 5.0, 60.0]);

        let kept = kept(&made, &stills);

        let held = packets(&made.at, PICTURE);
        let at = |time: f64| {
            let same = held.iter().find(|(held, _)| (held - time).abs() < 0.001);
            same.expect("a picture then").1.clone()
        };
        let whole = [
            (0.0, at(0.0)),
            (1.0, at(0.0)),
            (2.0, at(4.8)),
            (3.0, at(4.8)),
            (4.0, at(9.6)),
        ];
        assert_eq!(packets(&kept, PICTURE), whole, "{name}");
    }
}

#[test]
fn those_that_lean_back_are_drawn_by_one_decoder_as_in_their_film() {
    for how in ["open-gop=0", "open-gop=1", "open-gop=1:cabac=0:slices=3"] {
        let coded = ["-an", "-g", "12", "-x264-params", how];
        let made = film("film.mkv", &coded);
        let stills = stills_of(&made.at, &[0.0, 2.3, 4.9, 7.0]);

        let given = kept(&made, &stills);

        let whole = drawn(&made.at);
        let drawn = drawn(&given);
        assert!(stills.are_a_film().expect("read the pictures"));
        assert_eq!(drawn.len(), 4, "{how}");
        assert!(drawn.iter().all(|picture| whole.contains(picture)), "{how}");
    }
}

#[test]
fn those_of_a_film_drawn_little_by_little_are_none_together() {
    let coded = [
        "-an",
        "-bf",
        "0",
        "-x264-params",
        "intra-refresh=1:keyint=24",
    ];
    let made = film("film.mkv", &coded);

    let stills = stills_of(&made.at, &[0.0, 2.3, 4.9]);

    assert!(!stills.are_a_film().expect("read the pictures"));
}

#[test]
fn each_is_there_once_and_tells_for_how_many_moments() {
    let made = film("film.mkv", MUTE);
    let mut stills = stills_of(&made.at, &[0.0, 1.0, 2.0, 2.5, 9.7]);

    let moments = stills.once_each();

    assert_eq!((moments, stills.len()), (vec![3, 1, 1], 3));
}

#[test]
fn there_are_as_many_as_moments_and_none_after() {
    let made = film("film.mkv", MUTE);
    let [none, two] = [&[][..], &[0.0, 1.0]].map(|moments| stills_of(&made.at, moments));

    assert!(none.is_empty());
    assert_eq!(two.len(), 2);
    assert!(two.still(2).expect("read nothing").is_none());
}
