use std::io::Write;

use kroma_testing::temp_dir;

use super::testing::{block, cluster, element, value};
use super::*;

const SETS: usize = 4 << 10;

pub(super) const PICTURE: u8 = 1;
pub(super) const SOUND: u8 = 2;

pub(super) struct Film {
    pub(super) before: Vec<u8>,
    pub(super) clusters: Vec<Vec<u8>>,
}

fn track(number: u64, (kind, codec): (u64, &[u8])) -> Vec<u8> {
    let entry = [
        value(0xD7, number),
        value(0x73C5, 70 + number),
        value(0x83, kind),
    ];
    element(0xAE, &[&entry.concat(), &element(0x86, &[codec])])
}

pub(super) fn tracks() -> Vec<u8> {
    let picture = track(PICTURE.into(), (1, b"V_AV1"));
    let sound = track(SOUND.into(), (2, b"A_AC3"));
    element(0x1654_AE6B, &[&picture, &sound])
}

pub(super) fn info(lasting: f64) -> Vec<u8> {
    element(0x1549_A966, &[&element(0x4489, &[&lasting.to_be_bytes()])])
}

fn point(time: u64, place: usize) -> Vec<u8> {
    let place = [value(0xF7, PICTURE.into()), value(0xF1, place as u64)].concat();
    element(0xBB, &[&value(0xB3, time), &element(0xB7, &[&place])])
}

fn said(track: u64, name: &[u8], said: &[u8]) -> Vec<u8> {
    let told = element(
        0x67C8,
        &[&element(0x45A3, &[name]), &element(0x4487, &[said])],
    );
    element(
        0x7373,
        &[&element(0x63C0, &[&value(0x63C5, 70 + track)]), &told],
    )
}

pub(super) fn film() -> Film {
    let picture = |after, is_key, frame: &[u8]| block((PICTURE, after), is_key, frame);
    let sound = |after, frame: &[u8]| block((SOUND, after), true, frame);
    let clusters = vec![
        cluster(
            0,
            &[
                picture(0, true, b"p0"),
                sound(10, b"s0"),
                picture(40, false, b"p1"),
            ],
        ),
        cluster(
            2000,
            &[sound(-20, b"s1"), picture(0, true, b"p2"), sound(12, b"s2")],
        ),
        cluster(4000, &[picture(0, true, b"p3"), sound(8, b"s3")]),
    ];
    Film {
        before: [info(4040.0), tracks()].concat(),
        clusters,
    }
}

impl Film {
    fn index(&self) -> Vec<u8> {
        let index = |places: [usize; 3]| {
            let points = places.iter().zip([0, 2000, 4000]);
            let points: Vec<Vec<u8>> = points.map(|(place, time)| point(time, *place)).collect();
            element(0x1C53_BB6B, &[&points.concat()])
        };
        let first = self.before.len() + index([0; 3]).len();
        let second = first + self.clusters[0].len();
        index([first, second, second + self.clusters[1].len()])
    }

    fn opened(&self, more: &[u8]) -> Matroska {
        let inside = [&self.before, &self.index(), &self.clusters.concat(), more];
        opened(&inside.concat())
    }
}

pub(super) fn opened(inside: &[u8]) -> Matroska {
    let bytes = [element(0x1A45_DFA3, &[]), element(0x1853_8067, &[inside])].concat();
    Matroska::open(&file(&bytes))
        .expect("read it")
        .expect("a Matroska file")
}

fn file(bytes: &[u8]) -> File {
    let dir = temp_dir("matroska");
    let at = dir.path().join("film.mkv");
    let mut file = File::create(&at).expect("a file");
    file.write_all(bytes).expect("write it");
    File::open(at).expect("open it")
}

pub(super) fn read(
    film: &Matroska,
    from: Option<usize>,
    until: Option<usize>,
) -> Vec<(i64, Vec<u8>)> {
    let [picture, sound] = film.tracks() else {
        panic!("two tracks")
    };
    let key = |index: usize| film.keys()[index];
    let span = Span {
        from: from.map(key),
        until: until.map(key),
    };
    let mut buf = Vec::new();
    let chosen = Chosen {
        picture,
        sounds: vec![sound],
    };
    let samples = film.read(&chosen, span, &mut buf).expect("read a span");
    samples
        .iter()
        .map(|sample| (sample.time, buf[sample.range()].to_vec()))
        .collect()
}

pub(super) fn held(samples: &[(i64, &[u8])]) -> Vec<(i64, Vec<u8>)> {
    samples
        .iter()
        .map(|(time, bytes)| (*time, bytes.to_vec()))
        .collect()
}

#[test]
fn the_pictures_the_index_names_are_where_a_film_can_be_taken_up() {
    let film = film().opened(&[]);

    let times: Vec<i64> = film.keys().iter().map(|key| key.time).collect();

    assert_eq!(times, [0, 2000, 4000]);
}

#[test]
fn a_span_ends_where_the_next_picture_begins_even_inside_a_cluster() {
    let film = film().opened(&[]);

    assert_eq!(
        read(&film, None, Some(1)),
        held(&[(0, b"p0"), (10, b"s0"), (40, b"p1"), (1980, b"s1")])
    );
    assert_eq!(
        read(&film, Some(1), Some(2)),
        held(&[(2000, b"p2"), (2012, b"s2")])
    );
}

#[test]
fn the_last_span_goes_on_to_the_end_of_the_file() {
    let film = film().opened(&[]);

    assert_eq!(
        read(&film, Some(2), None),
        held(&[(4000, b"p3"), (4008, b"s3")])
    );
}

#[test]
fn a_film_lasts_as_long_as_its_file_says() {
    assert_eq!(film().opened(&[]).lasting(), 4040);
}

#[test]
fn a_film_ends_with_its_picture_where_the_file_says_when_that_is() {
    let tags = [
        said(2, b"DURATION", b"00:00:04.030"),
        said(1, b"DURATION", b"00:00:04.020"),
    ];
    let tags = element(0x1254_C367, &[&tags.concat()]);
    let film = film();

    let named = |place: usize| {
        let place = [
            element(0x53AB, &[&[0x12, 0x54, 0xC3, 0x67]]),
            value(0x53AC, place as u64),
        ];
        element(0x114D_9B74, &[&element(0x4DBB, &[&place.concat()])])
    };
    let led = Film {
        before: [named(0), film.before.clone()].concat(),
        clusters: film.clusters,
    };
    let place = led.before.len() + led.index().len() + led.clusters.concat().len();
    let led = Film {
        before: [named(place), film.before].concat(),
        ..led
    };

    assert_eq!(led.opened(&tags).lasting(), 4020);
}

#[test]
fn a_file_with_no_index_has_nowhere_to_be_taken_up() {
    let film = film();

    let opened = opened(&[&film.before[..], &film.clusters.concat()].concat());

    assert_eq!(opened.keys(), []);
}

#[test]
fn a_file_of_another_kind_is_not_opened() {
    let opened = Matroska::open(&file(b"\0\0\0\x18ftypisom")).expect("read it");

    assert!(opened.is_none());
}

#[test]
fn a_picture_further_than_the_index_says_is_read_up_to() {
    let mut film = film();
    let long = vec![7; 3 << 20];
    let before = [
        block((SOUND, -20), true, &long),
        block((PICTURE, 0), true, b"p2"),
    ];
    film.clusters[1] = cluster(2000, &before);

    let read = read(&film.opened(&[]), None, Some(1));

    let kept = [(0, &b"p0"[..]), (10, b"s0"), (40, b"p1"), (1980, &long)];
    assert!(read == held(&kept));
}

#[test]
fn a_picture_is_known_by_its_start_or_by_all_of_a_short_one() {
    let mut film = film();
    let long = [&b"start"[..], &vec![7; 300 << 10]].concat();
    film.clusters[2] = cluster(4000, &[block((PICTURE, 0), true, &long)]);
    let film = film.opened(&[]);
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: Vec::new(),
    };
    let start = |index: usize| {
        let start = film.picture_at(&chosen, film.keys()[index], (SETS, &mut Vec::new()));
        start.expect("read it")
    };

    assert_eq!(start(1), b"p2");
    assert!(start(2).starts_with(b"start") && long.starts_with(&start(2)));
}

#[test]
fn a_picture_that_is_not_where_the_index_says_has_no_start() {
    let film = film().opened(&[]);
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: Vec::new(),
    };
    let [_, second, _] = film.keys() else {
        panic!("three keys")
    };
    let nowhere = Key {
        time: 9000,
        ..*second
    };

    let start = film.picture_at(&chosen, nowhere, (SETS, &mut Vec::new()));

    assert_eq!(start.expect("read it"), b"");
}

#[test]
fn a_film_whose_sound_begins_after_a_large_picture_is_read_up_to_it() {
    let mut film = film();
    let large = vec![7; 3 << 20];
    let begun = [
        block((PICTURE, 0), true, &large),
        block((SOUND, 5), true, b"s0"),
        block((PICTURE, 40), true, &large),
        block((SOUND, 45), true, b"s1"),
    ];
    film.clusters[0] = cluster(0, &begun);
    let film = film.opened(&[]);
    let [picture, sound] = film.tracks() else {
        panic!("two tracks")
    };
    let chosen = Chosen {
        picture,
        sounds: vec![sound],
    };

    let [one, both] = [1, 2].map(|least| {
        let opening = film.opening(&chosen, (least, &mut Vec::new()));
        opening.expect("read it")
    });

    let sounds = |opening: &Opening| opening.samples.iter().filter(|held| held.of == 1).count();
    assert_eq!((one.begins, both.begins), (0, 0));
    assert_eq!(sounds(&one), 1);
    assert!(sounds(&both) > 1);
}

#[test]
fn a_film_without_sound_is_read_no_further_than_its_first_picture() {
    let mut film = film();
    let large = vec![7; 3 << 20];
    let begun = [
        block((PICTURE, 0), true, &large),
        block((PICTURE, 40), true, &large),
    ];
    film.clusters[0] = cluster(0, &begun);
    let film = film.opened(&[]);
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: Vec::new(),
    };

    let opening = film.opening(&chosen, (1, &mut Vec::new()));

    assert_eq!(opening.expect("read it").samples.len(), 1);
}

#[test]
fn a_picture_far_into_its_cluster_is_read_up_to() {
    let mut film = film();
    let before = [
        block((SOUND, -20), true, &vec![7; 400 << 10]),
        block((PICTURE, 0), true, b"p2"),
    ];
    film.clusters[1] = cluster(2000, &before);
    let film = film.opened(&[]);
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: Vec::new(),
    };

    let start = film.picture_at(&chosen, film.keys()[1], (SETS, &mut Vec::new()));

    assert_eq!(start.expect("read it"), b"p2");
}

#[test]
fn a_piece_longer_than_any_is_not_read() {
    let film = film().opened(&[]);
    let all = 0..usize::try_from(LARGEST_READ).expect("a length") + 1;

    let refused = film.go_on(&mut Vec::new(), (0, all));

    assert_eq!(
        refused.expect_err("too long").to_string(),
        "a piece too large to be one"
    );
}

#[test]
fn a_span_is_read_after_what_was_read_before() {
    let film = film().opened(&[]);
    let chosen = Chosen {
        picture: &film.tracks()[0],
        sounds: Vec::new(),
    };
    let span = Span {
        from: Some(film.keys()[2]),
        until: None,
    };
    let mut buf = vec![9; 100];

    let samples = film.read(&chosen, span, &mut buf).expect("read it");

    let held: Vec<&[u8]> = samples.iter().map(|sample| &buf[sample.range()]).collect();
    assert_eq!(held, [b"p3"]);
    assert_eq!(buf[..100], [9; 100]);
}
