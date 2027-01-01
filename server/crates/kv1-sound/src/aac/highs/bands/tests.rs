use super::*;
use crate::aac::highs::head::{Cut, Limits};

const USUAL: u32 = 48_000;
const LIMITS: Limits = Limits {
    bands: 2,
    most: 2,
    is_each_apart: true,
    is_sharp: true,
};

// Where the bands begin and end, how many of the finest are skipped, how they grow, whether
// that is altered, and how many of noise there are in an octave.
type Told = ([u8; 4], bool, u8);

fn bands((cut, is_altered, noise): Told, limits: u8, rate: u32) -> Option<Bands> {
    let [first, last, skipped, scale] = cut;
    let head = Head {
        is_coarse: false,
        cut: Cut {
            first,
            last,
            skipped,
            scale,
            is_altered,
            noise,
        },
        limits: Limits {
            bands: limits,
            ..LIMITS
        },
    };
    Bands::of(&head, rate)
}

fn usual(told: Told, limits: u8) -> Bands {
    bands(told, limits, USUAL).expect("bands")
}

fn patches(bands: &Bands) -> Vec<(usize, Range<usize>)> {
    let each = bands.patches.iter();
    each.map(|patch| (patch.from, patch.to.clone())).collect()
}

#[test]
fn bands_grow_with_how_high_they_are() {
    let bands = usual(([5, 14, 0, 2], false, 1), 2);

    assert_eq!(bands.fine, [13, 14, 15, 16, 17, 18, 19, 20, 22, 24, 26]);
    assert_eq!(bands.wide, [13, 15, 17, 19, 22, 26]);
    assert_eq!(bands.noise, [13, 26]);
    assert_eq!(bands.limits, [13, 17, 22]);
    assert_eq!(patches(&bands), [(1, 13..24)]);
    assert_eq!(bands.all(), 13..26);
}

#[test]
fn bands_may_be_all_as_wide() {
    let single = usual(([2, 5, 1, 0], false, 2), 3);
    let double = usual(([10, 10, 1, 0], true, 2), 2);

    assert_eq!(single.fine, (11..=32).collect::<Vec<_>>());
    assert_eq!(single.noise, [11, 16, 24, 32]);
    assert_eq!(single.limits, [11, 14, 16, 18, 22, 26, 32]);
    assert_eq!(patches(&single), [(3, 11..18), (2, 18..26), (4, 26..32)]);
    assert_eq!(double.fine, (19..=49).step_by(2).collect::<Vec<_>>());
    assert_eq!(double.noise, [19, 25, 37, 49]);
    assert_eq!(double.limits, [19, 25, 33, 43, 49]);
    assert_eq!(patches(&double), [(3, 19..33), (7, 33..43), (11, 43..49)]);
}

#[test]
fn bands_over_an_octave_may_grow_faster() {
    let plain = usual(([6, 9, 4, 2], false, 1), 3);
    let altered = usual(([6, 9, 3, 2], true, 2), 1);

    assert_eq!(
        plain.fine,
        [18, 19, 20, 22, 24, 26, 28, 30, 32, 35, 38, 41, 45]
    );
    assert_eq!(plain.noise, [18, 45]);
    assert_eq!(plain.limits, [18, 26, 32, 38, 45]);
    assert_eq!(patches(&plain), [(6, 18..26), (2, 26..38), (6, 38..45)]);
    assert_eq!(
        altered.fine,
        [17, 18, 19, 20, 22, 24, 26, 28, 30, 32, 35, 38, 41, 45]
    );
    assert_eq!(altered.noise, [17, 20, 28, 45]);
    assert_eq!(altered.limits, [17, 26, 38, 45]);
    assert_eq!(patches(&altered), [(5, 17..26), (2, 26..38), (6, 38..45)]);
}

#[test]
fn many_bands_are_made_from_few_low_ones() {
    let bands = usual(([1, 7, 0, 3], false, 1), 0);

    assert_eq!(
        bands.fine,
        [
            9, 10, 11, 12, 13, 14, 15, 16, 18, 20, 22, 24, 26, 29, 32, 35, 38
        ]
    );
    assert_eq!(bands.noise, [9, 18, 38]);
    assert_eq!(bands.limits, [9, 38]);
    let made = [
        (1, 9..16),
        (2, 16..22),
        (2, 22..29),
        (3, 29..35),
        (5, 35..38),
    ];
    assert_eq!(patches(&bands), made);
}

#[test]
fn bands_over_an_octave_are_no_narrower_than_those_under_it() {
    let bands = usual(([1, 4, 0, 3], false, 3), 1);

    let fine = [9, 10, 11, 12, 13, 14, 15, 16, 18, 19, 21, 23, 25, 27, 29];
    assert_eq!(bands.fine, fine);
    assert_eq!(bands.noise, [9, 11, 13, 15, 21, 29]);
    assert_eq!(patches(&bands), [(1, 9..16), (2, 16..23), (3, 23..29)]);
}

#[test]
fn low_notes_may_be_taken_from_where_the_finest_bands_begin() {
    let bands = usual(([0, 4, 4, 0], true, 2), 2);

    assert_eq!(bands.fine, [13, 15, 17, 19, 21, 23, 25, 27, 29]);
    assert_eq!(patches(&bands), [(1, 13..19), (1, 19..25), (3, 25..29)]);
}

#[test]
fn bands_may_be_made_from_as_many_as_six_runs_of_low_ones() {
    let bands = bands(([0, 8, 0, 0], false, 1), 2, 44_100).expect("bands");

    assert_eq!(bands.all(), 8..43);
    let starts: Vec<_> = bands
        .patches
        .iter()
        .map(|patch| (patch.from, patch.to.start))
        .collect();
    assert_eq!(
        starts,
        [(2, 8), (2, 14), (2, 20), (2, 26), (2, 32), (2, 38)]
    );
}

#[test]
fn there_are_more_bands_at_most_at_a_lower_rate() {
    let all = |first, last, rate| {
        let bands = bands(([first, last, 0, 0], false, 0), 2, rate)?;
        Some(bands.all())
    };

    assert_eq!([all(1, 8, 48_000), all(4, 9, 48_000)], [Some(9..41), None]);
    assert_eq!([all(3, 9, 44_100), all(2, 9, 44_100)], [Some(12..47), None]);
}

#[test]
fn high_notes_begin_where_the_low_ones_end_at_the_latest() {
    let first = |rate, cut| Some(bands((cut, false, 0), 2, rate)?.all().start);

    assert_eq!(first(48_000, [9, 6, 7, 3]), Some(32));
    assert_eq!(first(48_000, [10, 8, 7, 3]), None);
}

#[test]
fn bands_that_cannot_be_are_refused() {
    let none_at_all = ([11, 0, 0, 0], false, 2);
    let none_wide = ([0, 0, 0, 1], false, 2);
    let none_left = ([10, 0, 7, 1], false, 2);
    let one_edge = ([0, 14, 4, 0], true, 2);
    let reversed = ([15, 0, 0, 2], false, 2);
    let too_much_noise = ([0, 2, 0, 0], false, 3);

    assert!(bands(one_edge, 2, 44_100).is_none());
    assert!(bands(none_at_all, 2, USUAL).is_none());
    assert!(bands(none_wide, 2, USUAL).is_none());
    assert!(bands(none_left, 2, USUAL).is_none());
    assert!(bands(too_much_noise, 2, USUAL).is_none());
    assert!(bands(reversed, 2, USUAL).is_none());
}

#[test]
fn no_more_than_six_runs_of_low_bands_are_heard() {
    let skipping = |skipped| bands(([0, 7, skipped, 0], true, 0), 2, USUAL);

    let seven = [0, 1, 2].map(|skipped| skipping(skipped).is_none());
    let thin = skipping(3).expect("bands");

    assert_eq!(seven, [true; 3]);
    let starts: Vec<_> = (12..36).step_by(4).collect();
    let made: Vec<_> = starts.iter().map(|from| (2, *from..from + 4)).collect();
    assert_eq!(patches(&thin), made);
}

#[test]
fn the_only_run_of_low_bands_may_be_a_thin_one() {
    let bands = usual(([0, 14, 5, 0], false, 0), 2);

    assert_eq!(patches(&bands), [(4, 12..14)]);
}

#[test]
fn runs_go_on_to_the_top_where_few_bands_are_left_to_their_goal() {
    let bands = usual(([8, 15, 0, 1], true, 0), 2);

    let made = [(2, 16..30), (4, 30..42), (12, 42..45), (13, 45..48)];
    assert_eq!(patches(&bands), made);
}

#[test]
fn a_narrow_band_takes_no_more_from_the_widest_than_half_of_what_it_has_over() {
    let bands = usual(([13, 11, 0, 3], false, 0), 2);

    assert_eq!(bands.fine, [24, 26, 28, 31, 34, 37, 40, 44, 48, 51, 54]);
}
