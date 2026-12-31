//! Passages of films ffmpeg made, one after the other in one short film.

use std::path::{Path, PathBuf};
use std::process::Command;

use kv1::{Film, Form, Passages, Wanted};

use crate::support::{Made, PICTURE, Packet, SOUND, film, film_in_h265, packets};

const STEREO: Wanted = Wanted::Made(kv1::Making {
    form: Form::Stereo,
    levels: None,
    speech: None,
});
const A_BLOCK: f64 = 1024.0 / 48_000.0;
const A_DOLBY_BLOCK: f64 = 1536.0 / 48_000.0;

fn passages(made: &Made, moments: &[f64]) -> Passages {
    heard(made, (STEREO, 2.0), moments)
}

fn heard(made: &Made, (wanted, seconds): (Wanted, f64), moments: &[f64]) -> Passages {
    let film = Film::open(&made.at, &[(0, wanted)]).expect("a film read here");
    let moments = moments.iter().copied();
    film.passages(moments, seconds).expect("passages of it")
}

fn written(made: &Made, passages: &Passages) -> PathBuf {
    let mut all = passages.init();
    for index in 0..passages.len() {
        all.extend(passages.piece(index).expect("read").expect("a piece"));
    }
    let at = made.dir.path().join("passages.mp4");
    std::fs::write(&at, all).expect("write the pieces");
    at
}

fn between(packets: &[Packet], (from, until): (f64, f64)) -> Vec<Packet> {
    let within = |time: f64| (from - 0.001..until - 0.001).contains(&time);
    packets.iter().filter(|(time, _)| within(*time)).cloned().collect()
}

fn looks(packets: &[Packet]) -> Vec<&str> {
    packets.iter().map(|(_, look)| look.as_str()).collect()
}

// What a decoder that is given all of it draws, and what it complains of.
fn drawn(at: &Path) -> (Vec<String>, String) {
    let told = Command::new("ffmpeg")
        .args(["-v", "error", "-nostdin", "-i"])
        .arg(at)
        .args(["-an", "-fps_mode", "passthrough", "-f", "framemd5", "-"])
        .output()
        .expect("run ffmpeg");
    let pictures = String::from_utf8(told.stdout).expect("text");
    let pictures = pictures.lines().filter(|line| !line.starts_with('#'));
    let looks = |line: &str| line.rsplit(',').next().map(str::to_owned);
    let complaints = String::from_utf8(told.stderr).expect("text");
    (pictures.filter_map(looks).collect(), complaints)
}

fn goes_on(times: &[f64], step: f64) -> bool {
    times.windows(2).all(|two| (two[1] - two[0] - step).abs() < 0.002)
}

fn times(packets: &[Packet]) -> Vec<f64> {
    let mut times: Vec<f64> = packets.iter().map(|(time, _)| *time).collect();
    times.sort_by(f64::total_cmp);
    times
}

#[test]
fn passages_are_shown_one_after_the_other_as_if_nothing_was_between_them() {
    for name in ["film.mkv", "film.mp4"] {
        let made = film(name, &["-c:a", "ac3"]);
        let passages = passages(&made, &[2.5, 7.3]);

        let given = packets(&written(&made, &passages), PICTURE);

        let held = packets(&made.at, PICTURE);
        let expected = [between(&held, (2.4, 4.8)), between(&held, (7.2, 9.6))].concat();
        assert_eq!(looks(&given), looks(&expected), "{name}");
        let shown = times(&given);
        assert!(goes_on(&shown, 0.04), "{name}: {shown:?}");
        assert_eq!((passages.count(), passages.len()), (2, 2));
        assert!((passages.lasting().sum::<f64>() - 4.8).abs() < 0.001);
    }
}

#[test]
fn their_sound_goes_on_block_after_block_from_one_passage_to_the_next() {
    for (name, coded, wanted) in [
        ("film.mkv", "ac3", STEREO),
        ("film.mp4", "ac3", STEREO),
        ("film.mkv", "aac", Wanted::Kept),
        ("film.mp4", "aac", Wanted::Kept),
    ] {
        let made = film(name, &["-c:a", coded]);
        let passages = heard(&made, (wanted, 2.0), &[2.5, 7.3]);

        let given = times(&packets(&written(&made, &passages), SOUND));

        let blocks: Vec<i64> = given.iter().map(|at| (at / A_BLOCK).round() as i64).collect();
        let all: Vec<i64> = (0..(4.8 / A_BLOCK).ceil() as i64).collect();
        assert_eq!(blocks, all, "{name} {coded}");
    }
}

#[test]
fn one_decoder_draws_them_all_as_they_are_in_the_film() {
    for told in ["open-gop=0", "open-gop=1"] {
        for name in ["film.mkv", "film.mp4"] {
            let made = film_in_h265(name, told);
            let passages = passages(&made, &[4.0, 8.0]);
            let at = written(&made, &passages);

            let (given, complaints) = drawn(&at);

            let (whole, _) = drawn(&made.at);
            assert_eq!(complaints, "", "{name} {told}");
            assert!(given.iter().all(|picture| whole.contains(picture)), "{name} {told}");
            let shown = times(&packets(&at, PICTURE));
            let blocks = times(&packets(&at, SOUND));
            assert!(goes_on(&shown, 0.04), "{name} {told}: {shown:?}");
            assert!(goes_on(&blocks, A_BLOCK), "{name} {told}: {blocks:?}");
            let lasting = passages.lasting().sum::<f64>();
            assert!((lasting - shown.len() as f64 * 0.04).abs() < 0.002, "{name} {told}");
        }
    }
}

#[test]
fn a_passage_goes_on_from_piece_to_piece_and_to_the_end_of_the_film() {
    let leaning = "open-gop=1:bframes=4:b-adapt=0:scenecut=0:min-keyint=48";
    for name in ["film.mkv", "film.mp4"] {
        let made = film_in_h265(name, leaning);
        for (wanted, a_block, holes) in [(STEREO, A_BLOCK, 0), (Wanted::Kept, A_DOLBY_BLOCK, 1)] {
            let passages = heard(&made, (wanted, 5.0), &[2.5, 9.7]);

            let at = written(&made, &passages);

            let shown = times(&packets(&at, PICTURE));
            assert_eq!((passages.count(), passages.len(), shown.len()), (2, 3, 250));
            assert!(goes_on(&shown, 0.04), "{name} {wanted:?}: {shown:?}");
            let blocks = times(&packets(&at, SOUND));
            let steps = blocks.windows(2).map(|two| two[1] - two[0]);
            let uneven: Vec<f64> = steps.filter(|step| (step - a_block).abs() > 0.001).collect();
            assert_eq!(uneven.len(), holes, "{name} {wanted:?}: {uneven:?}");
            assert!(uneven.iter().all(|hole| (a_block..0.1).contains(hole)), "{uneven:?}");
        }
    }
}

#[test]
fn a_passage_after_the_end_of_the_sound_is_shown_without_any() {
    let made = film("film.mkv", &["-c:a", "ac3", "-af", "atrim=end=4"]);
    for (wanted, blocks) in [(STEREO, 113), (Wanted::Kept, 50)] {
        let passages = heard(&made, (wanted, 2.0), &[2.5, 7.3]);

        let at = written(&made, &passages);

        let shown = times(&packets(&at, PICTURE));
        assert!(goes_on(&shown, 0.04), "{wanted:?}: {shown:?}");
        assert_eq!(shown.len(), 120);
        assert_eq!(packets(&at, SOUND).len(), blocks, "{wanted:?}");
    }
}

#[test]
fn a_piece_asked_for_alone_is_the_one_given_in_its_turn() {
    let made = film("film.mkv", &["-an"]);
    let in_turn = passages(&made, &[2.5, 7.3]);

    let first = in_turn.piece(0).expect("read");

    let alone = passages(&made, &[2.5, 7.3]).piece(1).expect("read");
    assert!(first.is_some());
    assert_eq!(in_turn.piece(1).expect("read"), alone);
    assert_eq!(in_turn.piece(2).expect("read"), None);
}

#[test]
fn a_moment_shown_already_is_not_shown_again() {
    let made = film("film.mkv", &["-an"]);

    let passages = passages(&made, &[2.5, 3.0, 4.7, 5.0]);

    assert_eq!(passages.count(), 2);
    assert!((passages.lasting().sum::<f64>() - 4.8).abs() < 0.001);
}

#[test]
fn a_film_whose_pictures_all_lean_on_those_before_has_only_its_opening_to_show() {
    let coded = ["-an", "-g", "12", "-x264-params", "open-gop=1"];
    let made = film("film.mkv", &coded);

    let late = passages(&made, &[6.0, 9.0]);

    assert!(late.is_empty());
    assert_eq!((late.len(), late.piece(0).expect("read")), (0, None));
    assert_eq!(passages(&made, &[1.0]).count(), 1);
}
