use std::io::Write;

use flate2::Compression;
use flate2::write::ZlibEncoder;
use kroma_testing::temp_dir;

use super::super::testing::{block, cluster, element, opened, value};
use super::*;

const PICTURE: u8 = 1;
const LINES: u8 = 2;
const OTHERS: u8 = 3;
const ALL: Range<i64> = 0..i64::MAX;

type Told<'a> = (usize, i64, Option<i64>, &'a [u8]);

#[derive(Default)]
struct Film {
    /// What is said of how the blocks of the first track of lines are packed.
    packed: Vec<u8>,
    is_listed: bool,
    says_where: bool,
}

fn track(number: u8, kind: u64, more: &[u8]) -> Vec<u8> {
    let codec = if kind == 1 {
        &b"V_AV1"[..]
    } else {
        b"S_TEXT/UTF8\0"
    };
    let entry = [
        value(0xD7, number.into()),
        value(0x83, kind),
        element(0x86, &[codec]),
    ];
    element(0xAE, &[&entry.concat(), more])
}

fn group((track, after): (u8, i16), lasting: u64, held: &[u8]) -> Vec<u8> {
    let block = element(0xA1, &[&opened(track, after, 0), held]);
    element(0xA0, &[&block, &value(0x9B, lasting)])
}

// Two clusters: a picture and two lines in the first, two more in the second.
fn blocks() -> [Vec<Vec<u8>>; 2] {
    let picture = block((PICTURE, 0), true, b"picture");
    [
        vec![
            picture.clone(),
            group((LINES, 100), 900, b"one"),
            block((OTHERS, 200), true, b"un"),
        ],
        vec![
            picture,
            group((OTHERS, 0), 500, b"deux"),
            group((LINES, 300), 700, b"two"),
        ],
    ]
}

fn point((time, track): (u64, u8), cluster: usize, inside: Option<usize>) -> Vec<u8> {
    let inside = inside
        .map(|inside| value(0xF0, inside as u64))
        .unwrap_or_default();
    let place = [
        value(0xF7, track.into()),
        value(0xF1, cluster as u64),
        inside,
        value(0xB2, 400),
    ];
    element(
        0xBB,
        &[&value(0xB3, time), &element(0xB7, &[&place.concat()])],
    )
}

impl Film {
    fn index(&self, clusters: [usize; 2]) -> Vec<u8> {
        const TIMESTAMP: usize = 17;
        let mut points = Vec::new();
        for ((blocks, cluster), time) in blocks().iter().zip(clusters).zip([0, 2000]) {
            points.push(point((time, PICTURE), cluster, None));
            let after =
                [[(LINES, 100), (OTHERS, 200)], [(OTHERS, 0), (LINES, 300)]][usize::from(time > 0)];
            let mut inside = TIMESTAMP + blocks[0].len();
            for (block, (track, after)) in blocks[1..].iter().zip(after) {
                points.push(point(
                    (time + after, track),
                    cluster,
                    self.says_where.then_some(inside),
                ));
                inside += block.len();
            }
        }
        let is_kept = |nth: &usize| self.is_listed || nth % 3 == 0;
        let kept = points.iter().enumerate().filter(|(nth, _)| is_kept(nth));
        element(
            0x1C53_BB6B,
            &[&kept
                .map(|(_, point)| &point[..])
                .collect::<Vec<_>>()
                .concat()],
        )
    }

    fn written(&self) -> Vec<u8> {
        laid_out(&self.packed, &timed([0, 2000]), &|clusters| {
            self.index(clusters)
        })
    }

    fn opened(&self) -> Written {
        open(&self.written()).expect("a Matroska file")
    }
}

fn timed(times: [u64; 2]) -> [Vec<u8>; 2] {
    let [first, second] = blocks();
    [cluster(times[0], &first), cluster(times[1], &second)]
}

// A film of two clusters, whose index is written once it is known where they are.
fn laid_out(
    packed: &[u8],
    clusters: &[Vec<u8>; 2],
    index: &dyn Fn([usize; 2]) -> Vec<u8>,
) -> Vec<u8> {
    let tracks = [
        track(PICTURE, 1, &[]),
        track(LINES, 0x11, packed),
        track(OTHERS, 0x11, &[]),
    ];
    let before = element(0x1654_AE6B, &[&tracks.concat()]);
    let first = before.len() + index([0; 2]).len();
    let index = index([first, first + clusters[0].len()]);
    let inside = [before, index, clusters.concat()].concat();
    [element(0x1A45_DFA3, &[]), element(0x1853_8067, &[&inside])].concat()
}

fn index(points: &[Vec<u8>]) -> Vec<u8> {
    element(0x1C53_BB6B, &[&points.concat()])
}

fn open(bytes: &[u8]) -> Option<Written> {
    let dir = temp_dir("written");
    let at = dir.path().join("film.mkv");
    std::fs::write(&at, bytes).expect("write it");
    Written::open(&File::open(at).expect("open it")).expect("read it")
}

fn read(film: &Written, tracks: &[usize], span: Range<i64>) -> Vec<Caption> {
    let mut read = Vec::new();
    let each = &mut |caption| {
        read.push(caption);
        ControlFlow::Continue(())
    };
    film.read(tracks, &span, each).expect("read the subtitles");
    read
}

fn told(captions: &[Told<'_>]) -> Vec<Caption> {
    let caption = |(track, from, until, bytes): &Told<'_>| Caption {
        track: *track,
        from: *from,
        until: *until,
        bytes: bytes.to_vec(),
    };
    captions.iter().map(caption).collect()
}

const LISTED: Film = Film {
    packed: Vec::new(),
    is_listed: true,
    says_where: true,
};

#[test]
fn each_subtitle_is_read_at_the_place_the_index_names() {
    let film = LISTED.opened();

    let lines = read(&film, &[0], ALL);
    let all = read(&film, &[0, 1], ALL);

    assert_eq!(
        lines,
        told(&[(0, 100, Some(1000), b"one"), (0, 2300, Some(3000), b"two")])
    );
    let others = [
        (1, 200, Some(600), &b"un"[..]),
        (1, 2000, Some(2500), b"deux"),
    ];
    assert_eq!(all, [&lines[..1], &told(&others), &lines[1..]].concat());
}

#[test]
fn an_index_that_names_clusters_alone_is_enough() {
    let film = Film {
        says_where: false,
        ..LISTED
    }
    .opened();

    assert_eq!(
        read(&film, &[0, 1], ALL),
        read(&LISTED.opened(), &[0, 1], ALL)
    );
}

#[test]
fn a_film_whose_index_names_no_subtitle_is_gone_through() {
    let film = Film::default().opened();

    let lines = read(&film, &[0, 1], ALL);

    assert!(!film.is_listed(0));
    let expected: [Told<'_>; 4] = [
        (0, 100, Some(1000), b"one"),
        (1, 200, None, b"un"),
        (1, 2000, Some(2500), b"deux"),
        (0, 2300, Some(3000), b"two"),
    ];
    assert_eq!(lines, told(&expected));
}

#[test]
fn only_those_within_the_span_are_given() {
    for film in [LISTED, Film::default()] {
        let film = film.opened();

        let within = read(&film, &[0, 1], 150..2300);

        assert_eq!(
            within
                .iter()
                .map(|caption| caption.from)
                .collect::<Vec<_>>(),
            [200, 2000]
        );
    }
}

#[test]
fn reading_stops_where_it_is_told_to() {
    for film in [LISTED, Film::default()] {
        let mut count = 0;
        let each = &mut |_| {
            count += 1;
            ControlFlow::Break(())
        };

        film.opened()
            .read(&[0, 1], &ALL, each)
            .expect("read the subtitles");

        assert_eq!(count, 1);
    }
}

#[test]
fn a_film_tells_what_its_subtitles_are_and_when() {
    let film = LISTED.opened();

    assert_eq!(film.codecs().collect::<Vec<_>>(), ["S_TEXT/UTF8"; 2]);
    assert_eq!(
        (film.times(0), film.times(1), film.times(2)),
        (vec![100, 2300], vec![200, 2000], vec![])
    );
    assert_eq!(
        [0, 1, 2].map(|nth| film.is_listed(nth)),
        [true, true, false]
    );
    assert!(read(&film, &[7], ALL).is_empty());
}

fn encoding(inside: &[Vec<u8>]) -> Vec<u8> {
    element(0x6240, &[&inside.concat()])
}

fn packed(encodings: &[Vec<u8>]) -> Entry {
    let config = element(0x63A2, &[&zlib(b"config")]);
    let more = [config, element(0x6D80, &[&encodings.concat()])].concat();
    let mut entries = entry::entries(&track(LINES, 0x11, &more));
    entries.pop().expect("a track")
}

fn zlib(bytes: &[u8]) -> Vec<u8> {
    let mut packing = ZlibEncoder::new(Vec::new(), Compression::fast());
    packing.write_all(bytes).expect("pack it");
    packing.finish().expect("pack it")
}

fn held(entry: &Entry, bytes: &[u8]) -> Option<Vec<u8>> {
    entry
        .caption(&group((LINES, 0), 1, bytes), 0)
        .map(|made| made.bytes)
}

#[test]
fn what_is_packed_is_undone() {
    let without_its_start = [value(0x4254, 3), element(0x4255, &[b"st"])].concat();
    let left_out = packed(&[encoding(&[element(0x5034, &[&without_its_start])])]);
    let both = packed(&[encoding(&[value(0x5032, 3), element(0x5034, &[])])]);
    let config = packed(&[encoding(&[value(0x5032, 2), element(0x5034, &[])])]);

    assert_eq!(held(&left_out, b"art").as_deref(), Some(&b"start"[..]));
    assert_eq!(held(&both, &zlib(b"one")).as_deref(), Some(&b"one"[..]));
    assert_eq!(held(&config, b"one").as_deref(), Some(&b"one"[..]));
    assert_eq!([both.config, config.config], [b"config"; 2]);
}

#[test]
fn what_is_packed_in_another_way_is_not_read() {
    let other = encoding(&[element(0x5034, &[&value(0x4254, 1)])]);
    let zlibbed = encoding(&[element(0x5034, &[])]);

    let twice = packed(&[zlibbed.clone(), zlibbed.clone()]);
    let unknown = packed(&[other]);
    let damaged = packed(&[zlibbed]);

    assert_eq!(held(&twice, b"one"), None);
    assert_eq!(held(&unknown, b"one"), None);
    assert_eq!(held(&damaged, b"not zlib"), None);
}

#[test]
fn a_block_of_another_track_or_of_several_frames_is_none() {
    let laced = element(0xA3, &[&opened(LINES, 0, 0x02), b"one"]);
    let cases = [
        block((OTHERS, 0), true, b"one"),
        laced,
        value(0xE7, 9),
        Vec::new(),
    ];

    assert!(
        cases
            .iter()
            .all(|bytes| block_of(bytes, LINES.into()).is_none())
    );
}

#[test]
fn a_file_of_another_kind_has_none() {
    assert!(open(b"\0\0\0\x18ftypisom").is_none());
}

#[test]
fn a_subtitle_that_is_not_where_the_index_says_is_left_out() {
    let film = laid_out(&[], &timed([0, 20_000]), &|[first, second]| {
        index(&[
            point((150, LINES), first, None),
            point((100, LINES), first, Some(3)),
            point((21_000, LINES), second, None),
        ])
    });
    let film = open(&film).expect("a Matroska file");

    let lines = read(&film, &[0], ALL);

    assert_eq!(film.times(0), [100, 150, 21_000]);
    assert_eq!(lines, []);
}

#[test]
fn a_place_the_index_gives_no_time_is_passed_over() {
    let film = laid_out(&[], &timed([0, 2000]), &|[first, _]| {
        let place = [value(0xF7, LINES.into()), value(0xF1, first as u64)];
        let timeless = element(0xBB, &[&element(0xB7, &[&place.concat()])]);
        index(&[timeless, point((100, LINES), first, None)])
    });
    let film = open(&film).expect("a Matroska file");

    assert_eq!(film.times(0), [100]);
    assert_eq!(read(&film, &[0], ALL).len(), 1);
}

#[test]
fn a_subtitle_that_cannot_be_unpacked_is_left_out() {
    let zlibbed = encoding(&[element(0x5034, &[])]);
    let film = Film {
        packed: element(0x6D80, &[&zlibbed]),
        ..LISTED
    };

    let read = read(&film.opened(), &[0, 1], ALL);

    assert_eq!(
        read.iter().map(|line| line.track).collect::<Vec<_>>(),
        [1, 1]
    );
}

#[test]
fn a_long_subtitle_is_read_to_its_end() {
    let long = vec![b'a'; 40 << 10];
    let clusters = [
        cluster(0, &[group((LINES, 100), 900, &long)]),
        cluster(2000, &[]),
    ];
    let film = laid_out(&[], &clusters, &|[first, _]| {
        index(&[point((100, LINES), first, Some(17))])
    });
    let film = open(&film).expect("a Matroska file");

    let lines = read(&film, &[0], ALL);

    assert!(lines == told(&[(0, 100, Some(1000), &long)]));
}

#[test]
fn a_film_that_is_gone_through_is_left_once_the_span_is_past() {
    let film = laid_out(&[], &timed([0, 20_000]), &|_| index(&[]));
    let film = open(&film).expect("a Matroska file");

    let lines = read(&film, &[0, 1], 0..300);

    assert_eq!(
        lines,
        told(&[(0, 100, Some(1000), b"one"), (1, 200, None, b"un")])
    );
}

#[test]
fn a_film_is_gone_through_up_to_what_does_not_say_where_it_ends() {
    const ENDLESS: [u8; 9] = [0xEC, 0x01, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF, 0xFF];
    let film = [&Film::default().written()[..], &ENDLESS, &[0; 80]].concat();
    let film = open(&film).expect("a Matroska file");

    assert_eq!(read(&film, &[0, 1], ALL).len(), 4);
}

#[test]
fn a_subtitle_longer_than_any_is_not_read() {
    let film = LISTED.opened();

    let refused = film.reads.exactly(0, usize::MAX);

    assert_eq!(
        refused.expect_err("too long").to_string(),
        "a subtitle too large to be one"
    );
}
