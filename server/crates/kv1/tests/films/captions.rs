//! The subtitles of films ffmpeg made, each read from its own place.

use std::ops::ControlFlow;

use kv1::{Caption, Captions, Unread};

use crate::support::spoken;

fn read(captions: &Captions, most: usize) -> Vec<Caption> {
    let mut found = Vec::new();
    let each = |caption| {
        found.push(caption);
        if found.len() == most {
            ControlFlow::Break(())
        } else {
            ControlFlow::Continue(())
        }
    };
    captions
        .read(&[0], 0..i64::MAX, each)
        .expect("read the subtitles");
    found
}

#[test]
fn every_subtitle_comes_with_its_times_and_what_it_says() {
    let made = spoken("film.mkv");
    let captions = Captions::open(&made.at).expect("open the film");

    let found = read(&captions, usize::MAX);

    let one = Caption {
        track: 0,
        from: 500,
        until: Some(1000),
        bytes: b"One.".to_vec(),
    };
    let two = Caption {
        track: 0,
        from: 2000,
        until: Some(2500),
        bytes: b"Two.".to_vec(),
    };
    assert_eq!(found, [one, two]);
}

#[test]
fn reading_stops_when_it_is_told_to() {
    let made = spoken("film.mkv");
    let captions = Captions::open(&made.at).expect("open the film");

    let found = read(&captions, 1);

    assert_eq!(found.len(), 1);
}

#[test]
fn a_film_says_what_its_subtitles_are_and_where() {
    let made = spoken("film.mkv");

    let captions = Captions::open(&made.at).expect("open the film");

    assert_eq!(captions.codecs().collect::<Vec<_>>(), ["S_TEXT/UTF8"]);
    assert!(captions.config(0).is_empty());
    assert!(captions.is_listed(0));
    assert_eq!(captions.times(0), [500, 2000]);
    assert_eq!(captions.ratio((720, 576)), 1.25);
}

#[test]
fn the_subtitles_of_another_kind_of_file_are_told_to_be_unknown() {
    let made = spoken("film.mp4");

    let refused = Captions::open(&made.at).err().expect("no subtitles");

    assert!(matches!(refused, Unread::Unknown(_)));
    assert_eq!(
        refused.to_string(),
        "subtitles in this kind of file is not repackaged here"
    );
}

#[test]
fn a_file_that_is_not_there_is_told_so() {
    let made = spoken("film.mkv");

    let refused = Captions::open(&made.at.with_extension("none"))
        .err()
        .expect("no file");

    assert!(matches!(refused, Unread::Io(_)));
    assert!(
        refused
            .to_string()
            .starts_with("the film could not be read: ")
    );
}
