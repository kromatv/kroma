//! Pictures picked out of films ffmpeg made, for a sheet of them.

use kv1::{Film, Stills};

use crate::support::{PICTURE, film, packets};

const MUTE: &[&str] = &["-an"];

fn stills_of(at: &std::path::Path, moments: &[f64]) -> Stills {
    let film = Film::open(at, &[]).expect("open the film");
    film.stills(moments.iter().copied())
}

#[test]
fn each_is_the_last_picture_by_then_that_stands_alone() {
    for name in ["film.mkv", "film.mp4"] {
        let made = film(name, MUTE);
        let stills = stills_of(&made.at, &[0.0, 2.3, 4.9, 5.0, 60.0]);

        let mut given = stills.init();
        for index in 0..stills.len() {
            given.extend(stills.still(index).expect("read a picture").expect("one"));
        }
        let kept = made.dir.path().join("stills.mp4");
        std::fs::write(&kept, given).expect("keep what is given");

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
fn those_that_lean_back_are_no_film_together() {
    let [whole, open] = ["open-gop=0", "open-gop=1"].map(|how| {
        let made = film("film.mkv", &["-an", "-x264-params", how]);
        let stills = stills_of(&made.at, &[0.0, 2.3, 4.9]);
        stills.are_a_film().expect("read the pictures")
    });

    assert!(whole);
    assert!(!open);
}

#[test]
fn there_are_as_many_as_moments_and_none_after() {
    let made = film("film.mkv", MUTE);
    let [none, two] = [&[][..], &[0.0, 1.0]].map(|moments| stills_of(&made.at, moments));

    assert!(none.is_empty());
    assert_eq!(two.len(), 2);
    assert!(two.still(2).expect("read nothing").is_none());
}
