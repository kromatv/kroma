use super::super::restart::Restart;
use super::super::testing::{Fields, NO_CHANGE, begun, stereo, unit};
use super::*;

const END: (u32, u32) = (1, 1);
const LASTS_ALL: [(u32, u32); 3] = [(0b01, 2), (40, 9), (0, 5)];

// Samples of both channels, written as they are.
fn plain(count: usize, [left, right]: [i32; 2]) -> Fields {
    let one = [left, right].map(|sample| ((sample * 256 + (1 << 23)) as u32, 24));
    one.repeat(count)
}

fn first(sound: [i32; 2]) -> Vec<u8> {
    unit(
        true,
        &[[
            begun(&stereo()),
            LASTS_ALL.to_vec(),
            plain(40, sound),
            vec![END],
        ]
        .concat()],
    )
}

fn next(sound: [i32; 2]) -> Vec<u8> {
    unit(
        false,
        &[[vec![NO_CHANGE], plain(40, sound), vec![END]].concat()],
    )
}

// What each unit sounds like, which is the same all along.
fn heard(units: &[Vec<u8>]) -> Vec<[f32; 2]> {
    let mut decoder = Decoder::<2>::new(&Stream::of(&first([0, 0])).expect("a stream"));
    let each = units.iter().map(|unit| {
        let mut sound = vec![9.0];
        decoder.read(unit, &mut sound);
        let (pairs, _) = sound[1..].as_chunks::<2>();
        assert_eq!(pairs.len(), 40);
        assert!(pairs.iter().all(|pair| *pair == pairs[0]), "{pairs:?}");
        pairs[0]
    });
    each.collect()
}

#[test]
fn units_are_read_one_after_the_other() {
    let sound = heard(&[first([100, -200]), next([300, 400]), next([-1, 0])]);

    assert_eq!(sound, [[100.0, -200.0], [300.0, 400.0], [-1.0, 0.0]]);
}

#[test]
fn a_unit_may_be_of_several_blocks() {
    let block = |follows: u32| [vec![(follows, 1), NO_CHANGE], plain(8, [5, 6])].concat();
    let changes = [begun(&stereo()), vec![(0, 7)], plain(8, [5, 6])].concat();
    let blocks = [changes, block(0), block(0), block(0), block(0), vec![END]].concat();

    assert_eq!(heard(&[unit(true, &[blocks])]), [[5.0, 6.0]]);
}

#[test]
fn a_unit_whose_blocks_are_longer_than_it_is_silent() {
    let blocks = [
        begun(&stereo()),
        vec![(0b01, 2), (41, 9), (0, 5)],
        plain(41, [5, 6]),
        vec![END],
    ];

    assert_eq!(heard(&[unit(true, &[blocks.concat()])]), [[0.0, 0.0]]);
}

#[test]
fn all_is_silent_from_a_damaged_unit_up_to_where_it_can_be_read_again() {
    let mut damaged = next([7, 7]);
    damaged[20] ^= 1;

    let sound = heard(&[
        first([1, 2]),
        damaged,
        next([3, 4]),
        first([5, 6]),
        next([7, 8]),
    ]);

    assert_eq!(
        sound,
        [[1.0, 2.0], [0.0; 2], [0.0; 2], [5.0, 6.0], [7.0, 8.0]]
    );
}

#[test]
fn a_unit_that_stops_too_early_is_silent() {
    let stops = [begun(&stereo()), LASTS_ALL.to_vec(), plain(30, [5, 6])].concat();

    assert_eq!(heard(&[unit(true, &[stops]), Vec::new()]), [[0.0; 2]; 2]);
}

#[test]
fn channels_are_mixed_before_they_are_heard() {
    let matrix = [
        (1, 1),
        (1, 4),
        (1, 4),
        (0, 4),
        (1, 1),
        (1, 1),
        (0b01, 2),
        (0, 1),
        (0, 2),
    ];
    let up = [(1, 1), (0, 4), (1, 4)];
    let changes = [&[(0b01, 2), (40, 9)][..], &matrix, &up, &[(0, 3)]].concat();
    let samples = [vec![(1, 1)], plain(1, [50, 60])].concat().repeat(40);
    let blocks = [begun(&stereo()), changes, samples, vec![END]].concat();

    assert_eq!(
        heard(&[unit(true, &[blocks])]),
        [[50.0, 100.0 + 2.0 / 256.0]]
    );
}

#[test]
fn a_block_that_says_how_long_it_is_sounds_the_same() {
    let restart = Restart {
        is_checked: true,
        ..stereo()
    };
    let samples = [vec![(1928, 16)], plain(40, [5, 6]), vec![(0, 8), END]].concat();
    let blocks = [begun(&restart), LASTS_ALL.to_vec(), samples].concat();

    assert_eq!(heard(&[unit(true, &[blocks])]), [[5.0, 6.0]]);
}

#[test]
fn a_unit_that_leaves_out_more_bits_than_its_samples_have_is_silent() {
    let unused = [(1, 1), (4, 4), (4, 4)];
    let three_bits = [(1, 1), (0, 3), (0, 2), (3, 5)];
    let changes = [
        &[(0b01, 2), (40, 9), (0, 2)][..],
        &unused,
        &three_bits,
        &[(0, 1)],
    ]
    .concat();
    let blocks = [begun(&stereo()), changes, plain(40, [5, 6]), vec![END]].concat();

    assert_eq!(heard(&[unit(true, &[blocks])]), [[0.0, 0.0]]);
}
