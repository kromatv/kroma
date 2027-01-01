//! A film as the file a device keeps, held against the film itself.

use std::cell::RefCell;
use std::sync::Arc;

use crate::support::{Made, PICTURE, SOUND, film, film_in_he_aac, is_the_same, packets};
use kv1::{Film, Form, Line, Part, Text, Wanted, Whole};

const TWO_SOUNDS: [&str; 10] = [
    "-map", "0:v", "-map", "1:a", "-map", "1:a", "-c:a:0", "eac3", "-c:a:1", "ac3",
];

fn lines() -> Text {
    let line = |(from, to): (u64, u64), text: &str| Line {
        from,
        to,
        text: text.to_owned(),
        styles: Vec::new(),
    };
    Text {
        language: Some("eng".to_owned()),
        lines: vec![line((500, 5500), "One."), line((7000, 8000), "Two.")],
    }
}

fn whole(made: &Made, sounds: &[(usize, Wanted)]) -> Arc<Whole> {
    whole_knowing(made, sounds, &[])
}

fn whole_knowing(made: &Made, sounds: &[(usize, Wanted)], learned: &[u8]) -> Arc<Whole> {
    let film = Film::open(&made.at, sounds).expect("a film read here");
    Whole::new(film, vec![lines()], learned)
}

fn bytes_from(whole: &Arc<Whole>, at: u64) -> Vec<u8> {
    let (mut parts, before) = whole.from(at).expect("the parts");
    let mut bytes = Vec::new();
    while let Some(part) = parts.read().expect("read") {
        bytes.extend(part.made());
    }
    bytes.extend(whole.end().expect("the end"));
    bytes.split_off(before as usize)
}

fn written(made: &Made, bytes: &[u8]) -> std::path::PathBuf {
    let at = made.dir.path().join("kept.mp4");
    std::fs::write(&at, bytes).expect("write it");
    at
}

#[test]
fn he_aac_of_a_file_lasts_as_long_as_in_the_film() {
    let made = film_in_he_aac("film.mp4");
    let whole = whole(&made, &[(0, Wanted::Kept)]);

    let kept = written(&made, &bytes_from(&whole, 0));

    is_the_same(&packets(&kept, SOUND), &packets(&made.at, SOUND));
}

#[test]
fn a_file_holds_the_picture_every_sound_and_the_text() {
    let made = film("film.mp4", &TWO_SOUNDS);
    let whole = whole(&made, &[(0, Wanted::Kept), (1, Wanted::Kept)]);

    let kept = written(&made, &bytes_from(&whole, 0));

    is_the_same(&packets(&kept, PICTURE), &packets(&made.at, PICTURE));
    is_the_same(&packets(&kept, "a:0"), &packets(&made.at, "a:0"));
    is_the_same(&packets(&kept, "a:1"), &packets(&made.at, "a:1"));
    let shown: Vec<f64> = packets(&kept, "s:0")
        .iter()
        .map(|(time, _)| *time)
        .collect();
    assert_eq!(shown, [0.0, 0.5, 5.5, 7.0, 8.0, 9.6]);
}

#[test]
fn a_file_is_as_long_as_was_told_before_any_of_it_was_read() {
    let made = film("film.mp4", &TWO_SOUNDS);
    let whole = whole(&made, &[(0, Wanted::Kept), (1, Form::Stereo.into())]);
    let told = whole.bytes();

    let bytes = bytes_from(&whole, 0);

    assert_eq!(told, Some(bytes.len() as u64));
}

#[test]
fn a_film_that_does_not_say_what_it_holds_is_counted_first() {
    let made = film("film.mkv", &TWO_SOUNDS);
    let whole = whole(&made, &[(0, Wanted::Kept)]);
    assert_eq!(whole.bytes(), None);

    let said = RefCell::new(vec![whole.known()]);
    let counted = whole.count(|| {
        said.borrow_mut().push(whole.known());
        true
    });

    let bytes = bytes_from(&whole, 0);
    assert_eq!(counted.expect("read"), Some(bytes.len() as u64));
    assert_eq!(whole.bytes(), Some(bytes.len() as u64));
    let said = said.into_inner();
    assert!(
        said.is_sorted() && said.first() == Some(&0.0) && said.last() == Some(&1.0),
        "{said:?}"
    );
    is_the_same(
        &packets(&written(&made, &bytes), PICTURE),
        &packets(&made.at, PICTURE),
    );
}

#[test]
fn counting_stops_when_it_is_told_to_and_goes_on_from_there() {
    let made = film("film.mkv", &TWO_SOUNDS);
    let whole = whole(&made, &[(0, Wanted::Kept)]);

    let stopped = whole.count(|| false).expect("read");
    let begun = whole.known();
    let counted = whole.count(|| true).expect("read");

    assert_eq!((stopped, counted), (None, whole.bytes()));
    assert!(begun > 0.0 && begun < 1.0, "{begun}");
    assert_eq!(counted, Some(bytes_from(&whole, 0).len() as u64));
}

#[test]
fn a_film_counted_once_tells_its_length_to_the_next_one() {
    let made = film("film.mkv", &TWO_SOUNDS);
    let first = whole(&made, &[(0, Wanted::Kept)]);
    let counted = first.count(|| true).expect("read");

    let second = whole_knowing(&made, &[(0, Wanted::Kept)], &first.learned());

    assert!(counted.is_some());
    assert_eq!(second.bytes(), counted);
}

#[test]
fn the_rest_of_a_file_is_what_it_would_have_been() {
    const TRUE_HD: &[&str] = &["-ac", "2", "-c:a", "truehd", "-strict", "-2"];
    let two = [(0, Form::Stereo.into()), (1, Wanted::Kept)];
    for (name, coded, sounds) in [
        ("film.mp4", &TWO_SOUNDS[..], &two[..]),
        ("film.mkv", TRUE_HD, &two[..1]),
    ] {
        let made = film(name, coded);
        let first = whole(&made, sounds);
        first.count(|| true).expect("read");
        let all = bytes_from(&first, 0);

        let len = all.len();
        for at in [1, 5000, len / 3, len / 2, len - len / 8, len - 1] {
            let rest = bytes_from(&whole_knowing(&made, sounds, &first.learned()), at as u64);
            assert!(rest == all[at..], "{name} from {at}");
        }
    }
}

#[test]
fn what_was_learned_of_a_file_spares_the_reading_of_its_start() {
    let made = film("film.mp4", &TWO_SOUNDS);
    let sounds = [(0, Form::Stereo.into())];
    let first = whole(&made, &sounds);
    let all = bytes_from(&first, 0);

    let second = whole_knowing(&made, &sounds, &first.learned());
    let (mut parts, _) = second.from(all.len() as u64 - 1).expect("the parts");

    assert!(parts.read().expect("read").is_none());
    assert_eq!(second.learned(), first.learned());
    assert!(bytes_from(&second, 9000) == all[9000..]);
}

#[test]
fn parts_are_the_same_made_in_any_order() {
    let made = film("film.mp4", &TWO_SOUNDS);
    let whole = whole(&made, &[(0, Form::Stereo.into())]);
    let in_order = bytes_from(&whole, 0);

    let (mut parts, _) = whole.from(0).expect("the parts");
    let mut read = Vec::new();
    while let Some(part) = parts.read().expect("read") {
        read.push(part);
    }
    let mut parts: Vec<Vec<u8>> = read.into_iter().rev().map(Part::made).collect();
    parts.reverse();

    assert!(in_order.starts_with(&parts.concat()));
}

#[test]
fn a_file_has_no_end_before_all_of_it_was_made() {
    let made = film("film.mp4", &TWO_SOUNDS);

    let end = whole(&made, &[(0, Wanted::Kept)]).end();

    assert!(end.is_err());
}

#[test]
fn a_file_is_taken_up_midway_by_one_that_never_made_its_start() {
    let made = film("film.mp4", &TWO_SOUNDS);
    let sounds = [(0, Form::Stereo.into())];
    let all = bytes_from(&whole(&made, &sounds), 0);
    let middle = all.len() / 2;

    let whole = whole(&made, &sounds);
    let rest = bytes_from(&whole, middle as u64);

    assert!(rest == all[middle..]);
    assert!(whole.fits());
}

#[test]
fn a_line_shown_all_through_a_part_begins_in_none_of_it() {
    let made = film("film.mp4", &TWO_SOUNDS);
    let film = Film::open(&made.at, &[(0, Wanted::Kept)]).expect("a film read here");
    let long = Line {
        from: 0,
        to: 12_000,
        text: "Always.".to_owned(),
        styles: Vec::new(),
    };
    let text = Text {
        language: None,
        lines: vec![long],
    };
    let whole = Whole::new(film, vec![text], &[]);

    let kept = written(&made, &bytes_from(&whole, 0));

    assert_eq!(packets(&kept, "s:0").len(), 1);
    is_the_same(&packets(&kept, PICTURE), &packets(&made.at, PICTURE));
}
