//! A film whose pictures are made smaller on the way into the file.

use std::path::{Path, PathBuf};
use std::process::Command;
use std::sync::Arc;

use crate::support::{Made, PICTURE, SOUND, film, film_in_h265, is_the_same, packets};
use kv1::{Aside, Effort, Film, Form, Part, Room, Wanted, Whole};

fn opened(made: &Made) -> Arc<Film> {
    Film::open(&made.at, &[(0, Wanted::Kept)]).expect("a film read here")
}

fn smaller(made: &Made) -> Arc<Whole> {
    Whole::smaller(opened(made), Vec::new()).expect("a film that can be made smaller")
}

/// The file `whole` makes with the parts `is_taken` answers for made smaller, and how
/// many seconds of it there are.
fn written(made: &Made, whole: &Arc<Whole>, is_taken: impl Fn(usize) -> bool) -> (PathBuf, f64) {
    let (mut parts, _) = whole.from(0).expect("the parts");
    let (mut bytes, mut seconds) = (Vec::new(), 0.0);
    let mut room = Room::default();
    let effort = |nth: usize| {
        if nth % 4 < 2 {
            Effort::Less
        } else {
            Effort::More
        }
    };
    for nth in 0.. {
        let Some(mut part) = parts.read().expect("read") else {
            break;
        };
        let (lasts, weighs) = part.weight();
        if is_taken(nth) && weighs > 0 {
            assert!(part.shrink(&mut room, effort(nth)), "part {nth}");
            assert!(part.weight().1 < weighs);
        }
        seconds += lasts;
        bytes.extend(part.made());
    }
    bytes.extend(whole.end().expect("the end"));
    let at = made.dir.path().join("smaller.mp4");
    std::fs::write(&at, bytes).expect("write it");
    (at, seconds)
}

/// How many pictures a decoder shows of `film`, and what it says against it.
fn shown(film: &Path) -> (usize, String) {
    let decoded = Command::new("ffmpeg")
        .args(["-v", "error", "-i"])
        .arg(film)
        .args(["-map", "0:v", "-f", "framemd5", "-"])
        .output()
        .expect("run ffmpeg");
    let pictures = String::from_utf8_lossy(&decoded.stdout);
    let count = pictures
        .lines()
        .filter(|line| !line.starts_with('#'))
        .count();
    (count, String::from_utf8_lossy(&decoded.stderr).into_owned())
}

fn times(packets: &[(f64, String)]) -> Vec<f64> {
    packets.iter().map(|(time, _)| *time).collect()
}

#[test]
fn every_picture_of_a_smaller_film_is_there_with_its_sound() {
    for made in [
        film_in_h265("film.mp4", "bframes=4"),
        film_in_h265("film.mkv", "open-gop=1:bframes=3"),
        film("film.mp4", &["-c:a", "ac3"]),
        film("film.mkv", &["-c:a", "ac3"]),
    ] {
        let name = made.at.display();
        let whole = smaller(&made);

        let can_be = whole.can_be_smaller().expect("read");
        let (at, seconds) = written(&made, &whole, |_| true);

        assert!(can_be);
        assert_eq!(shown(&at), (300, String::new()), "{name}");
        is_the_same(&packets(&at, SOUND), &packets(&made.at, SOUND));
        assert_eq!(times(&packets(&at, PICTURE)).len(), 300);
        assert!((seconds - whole.seconds()).abs() < 0.1, "{seconds}");
        let [small, large] = [&at, &made.at].map(|at| std::fs::metadata(at).expect("a file").len());
        assert!(small < large, "{small} of {large}");
    }
}

#[test]
fn parts_left_as_they_are_lie_between_smaller_ones() {
    for made in [
        film_in_h265("film.mp4", "bframes=4"),
        film("film.mp4", &["-c:a", "ac3"]),
    ] {
        let (at, _) = written(&made, &smaller(&made), |nth| nth % 2 == 1);

        let (given, film) = (packets(&at, PICTURE), packets(&made.at, PICTURE));
        let kept = given
            .iter()
            .zip(&film)
            .filter(|(given, film)| given.1 == film.1);
        let kept = kept.count();
        assert!(kept > 0 && kept < 300, "{kept} of 300");
        assert_eq!(shown(&at), (300, String::new()));
    }
}

#[test]
fn a_part_set_aside_is_the_one_it_was() {
    let made = film_in_h265("film.mkv", "bframes=4");
    for sound in [Wanted::Kept, Form::Stereo.into()] {
        let film = Film::open(&made.at, &[(0, sound)]).expect("a film read here");
        let whole = Whole::smaller(film, Vec::new()).expect("a film that can be made smaller");
        let read = || {
            let (mut parts, _) = whole.from(0).expect("the parts");
            std::iter::from_fn(move || parts.read().expect("read"))
        };

        let pictures: usize = read().map(|part| part.weight().1).sum();
        let aside: Vec<_> = read().map(Part::set_aside).collect();
        let sounds: usize = aside.iter().map(Aside::weight).sum();
        let ready: usize = read().map(|part| part.ready().weight()).sum();
        let again = aside.into_iter().map(Aside::made);
        let again: Vec<_> = again.collect::<Result<_, _>>().expect("read again");

        let bytes = again.iter().map(Vec::len).sum::<usize>();
        assert!(sounds > 100_000 && sounds + pictures < bytes, "{sounds}");
        assert_eq!(ready, sounds + pictures);
        assert!(again.into_iter().eq(read().map(Part::made)));
    }
}

#[test]
fn a_film_that_is_not_known_is_not_made_smaller() {
    let without_arithmetic = film("film.mp4", &["-coder", "vlc", "-c:a", "ac3"]);
    let with_scales = film_in_h265("film.mp4", "scaling-list=default");
    let in_av1 = film(
        "film.mp4",
        &["-c:v", "libsvtav1", "-preset", "12", "-c:a", "ac3"],
    );

    for made in [without_arithmetic, with_scales, in_av1] {
        assert!(Whole::smaller(opened(&made), Vec::new()).is_none());
    }
}

#[test]
fn a_part_of_a_film_that_is_kept_is_never_made_smaller() {
    let made = film_in_h265("film.mp4", "bframes=0");
    let whole = Whole::new(opened(&made), Vec::new(), &[]);
    let (mut parts, _) = whole.from(0).expect("the parts");
    let mut part = parts.read().expect("read").expect("a part");

    assert!(!part.shrink(&mut Room::default(), Effort::More));
    assert!(!whole.can_be_smaller().expect("read"));
}

#[test]
fn a_part_that_would_hardly_weigh_less_stays_as_it_is() {
    let made = film_in_h265("film.mp4", "bframes=0:qp=49");
    let whole = smaller(&made);
    let (mut parts, _) = whole.from(0).expect("the parts");
    let mut parts = std::iter::from_fn(|| parts.read().expect("read"));
    let mut part = parts.find(|part| part.weight().1 > 0).expect("a part");
    let before = part.weight();

    let is_smaller = part.shrink(&mut Room::default(), Effort::More);

    assert!(!is_smaller);
    assert_eq!(part.weight(), before);
}

#[test]
fn a_part_whose_pictures_are_damaged_stays_as_it_is() {
    let made = film_in_h265("film.mp4", "bframes=4");
    let mut bytes = std::fs::read(&made.at).expect("a film");
    let middle = bytes.len() / 2;
    bytes[middle..middle + 2000].fill(0);
    std::fs::write(&made.at, bytes).expect("write it");
    let whole = smaller(&made);
    let (mut parts, _) = whole.from(0).expect("the parts");
    let mut room = Room::default();
    let mut are_smaller = Vec::new();

    while let Some(mut part) = parts.read().expect("read") {
        let before = part.weight().1;
        let is_smaller = part.shrink(&mut room, Effort::More);
        assert_eq!(part.weight().1 < before, is_smaller);
        are_smaller.push(is_smaller);
    }

    assert!(are_smaller.contains(&true) && are_smaller.contains(&false));
}
