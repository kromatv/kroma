use super::super::books::books;
use super::super::coding::{Held, Numbers};
use super::super::testing::frame;
use super::*;
use crate::bits::testing::written;

const FINE: (u32, u32) = (6, 3);

// A left channel of four bands, and a right one of two that takes the others from
// it.
fn coding(scales: Scales) -> Coding {
    let channel = |bands, source| Channel {
        bands,
        sampled: bands,
        source,
        depths: Numbers::Plain(5),
        changes: &books().changes[3],
        scales,
        samples: [(Held::Plain, 1.0); DEEPEST + 1],
    };
    Coding {
        parts: 1,
        channels: vec![channel(4, None), channel(2, Some(0))],
    }
}

fn read(scales: Scales, fields: &[(u32, u32)]) -> Option<Part> {
    let bytes = written(fields);
    Part::read(&mut Bits::at(&bytes, 0), (&frame(), &coding(scales)))
}

// A part of eight samples where only the first left band is heard, `deep` and as
// loud as `scale` says, and the share the right channel takes of the others.
fn quiet(deep: u32, scale: (u32, u32), shares: &[(u32, u32)]) -> Vec<(u32, u32)> {
    let silent = [(0, 5); 5];
    [
        &[(0, 2), (0, 3), (0, 6), (deep, 5)],
        &silent[..],
        &[scale],
        shares,
    ]
    .concat()
}

#[test]
fn a_part_says_how_deep_and_how_loud_each_band_is() {
    let foretold = [(0b0100, 4), (0b01, 2), (4095, 12), (7, 12)];
    let depths = [5, 0, 12, 26, 3, 0].map(|depth| (depth, 5));
    let changes = [0, 2, 0, 1].map(|change| (change, 2));
    let loudness = [100, 20, 21, 124, 2, 0].map(|scale| (scale, 7));
    let shares = [FINE, (0, 7), (40, 7)];
    let head = [(3, 2), (0, 3)];
    let fields = [&head, &foretold[..], &depths, &changes, &loudness, &shares].concat();

    let part = read(Scales::Fine, &fields).expect("a part");

    let [left, right, ..] = &part.channels;
    assert_eq!(part.eights, 4);
    assert_eq!(left.foretold[..4], [None, Some(4095), None, None]);
    assert_eq!(right.foretold[..2], [None, Some(7)]);
    assert_eq!(left.depths[..4], [5, 0, 12, 26]);
    assert_eq!((left.changes[2], right.changes[0]), (2, 1));
    let expected = [[398_107.0; 2], [0.0; 2], [16.0, 18.0], [8_317_638.0; 2]];
    assert_eq!(left.loudness[..4], expected);
    assert_eq!(right.loudness[0], [2.0, 1.0]);
    assert_eq!((right.shares[2], right.shares[3]), (1.0, 10.0));
}

#[test]
fn a_coarse_scale_is_every_other_one() {
    let nothing = [FINE, (0, 14)];

    let part = read(Scales::Coarse, &quiet(3, (50, 6), &nothing)).expect("a part");

    assert_eq!(part.channels[0].loudness[0], [398_107.0; 2]);
}

#[test]
fn what_no_stream_may_say_is_refused() {
    let nothing = [FINE, (0, 14)];

    assert!(read(Scales::Fine, &quiet(26, (124, 7), &nothing)).is_some());
    assert!(read(Scales::Fine, &quiet(27, (124, 7), &nothing)).is_none());
    assert!(read(Scales::Fine, &quiet(26, (125, 7), &nothing)).is_none());
    assert!(read(Scales::Fine, &quiet(26, (124, 7), &[(7, 3)])).is_none());
    assert!(read(Scales::Fine, &quiet(26, (124, 7), &[FINE, (65, 7)])).is_none());
    let one_less = (0b100, 3);
    assert!(
        read(
            Scales::Coded(&books().scales[3]),
            &quiet(26, one_less, &nothing)
        )
        .is_none()
    );
}
