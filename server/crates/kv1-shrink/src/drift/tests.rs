use super::border::Near;
use super::*;
use crate::sets::OfFilm;
use crate::tree::Around;

const EVERYWHERE: Around = Around {
    left: true,
    above: true,
    above_right: true,
    above_left: true,
};

fn film() -> OfFilm {
    OfFilm {
        size: [128, 128],
        blocks: [3, 6],
        ..OfFilm::default()
    }
}

/// A slope of `side` numbers a side, in rows of 32.
fn slope(side: usize, [across, down]: [i16; 2]) -> Vec<i16> {
    let number = |at: usize| {
        let (column, row) = (at % 32, at / 32);
        let is_inside = column < side && row < side;
        i16::from(is_inside) * (across * column as i16 + down * row as i16 - 100)
    };
    (0..32 * 32).map(number).collect()
}

#[test]
fn a_block_drawn_from_its_coefficients_is_what_it_was() {
    for side in [4, 8, 16] {
        let was = slope(side, [20, -8]);
        let mut is = vec![0; was.len()];

        let coefficients = there::<1>((&was, 32, 0), side);
        back::<1>(&coefficients, (&mut is, 32, 0), side);

        let apart = was.iter().zip(&is).map(|(was, is)| (was - is).abs());
        let farthest = apart.max().unwrap_or_default();
        assert!(farthest <= 8, "{side} a side: {farthest} apart");
    }
}

#[test]
fn an_even_block_has_one_coefficient() {
    let even = [300; 32 * 32];

    let of = |side: usize| there::<1>((&even, 32, 0), side);

    for (side, first) in [(4, 1200), (8, 2400), (16, 4800)] {
        let [lowest, others @ ..] = of(side);
        assert!((lowest - first).abs() <= 8, "{side} a side: {lowest}");
        assert!(others.iter().all(|other| other.abs() <= 4));
    }
}

#[test]
fn both_planes_of_the_chroma_lie_in_one() {
    let was = slope(16, [6, 3]);
    let mut woven = vec![0; 2 * was.len()];
    for (at, number) in was.iter().enumerate() {
        woven[2 * at + 1] = *number;
    }
    let mut is = woven.clone();

    let coefficients = there::<2>((&woven, 64, 1), 8);
    back::<2>(&coefficients, (&mut is, 64, 1), 8);

    assert_eq!(coefficients, there::<1>((&was, 32, 0), 8));
    assert!(is.iter().step_by(2).all(|number| *number == 0));
    assert!((is[1] - 2 * was[0]).abs() <= 5);
}

#[test]
fn what_is_round_a_square_was_drawn_before_it() {
    let film = film();
    let of = |at: [i32; 2], side: i32| near(&film, EVERYWHERE, (at, side));
    let all = Near {
        left: true,
        above: true,
        corner: true,
        right: 8,
        below: 8,
    };

    assert_eq!(of([64, 64], 8), all);
    assert_eq!(
        of([72, 72], 8),
        Near {
            right: 0,
            below: 0,
            ..all
        }
    );
    assert_eq!(of([72, 64], 8), Near { below: 0, ..all });
    assert_eq!(of([64, 72], 8), all);
    assert_eq!(
        of([120, 64], 8),
        Near {
            right: 0,
            below: 0,
            ..all
        }
    );
    assert_eq!(of([64, 120], 8), Near { below: 0, ..all });
    assert_eq!(
        near(&film, Around::default(), ([64, 64], 8)),
        Near::default()
    );
}

#[test]
fn a_border_that_is_missing_is_taken_from_beside_it() {
    let plane: Vec<i16> = (0..256).collect();
    let of = |near: Near| {
        let border = border::<1>(near, (&plane, 16, 0x44), (4, 0, 7));
        [
            border[CORNER - 8],
            border[CORNER - 1],
            border[CORNER],
            border[CORNER + 1],
            border[CORNER + 8],
        ]
    };
    let all = Near {
        left: true,
        above: true,
        corner: true,
        right: 4,
        below: 4,
    };

    assert_eq!(of(all), [0xB3, 0x43, 0x33, 0x34, 0x3B]);
    assert_eq!(
        of(Near {
            right: 0,
            below: 0,
            ..all
        }),
        [0x73, 0x43, 0x33, 0x34, 0x37]
    );
    let left = Near {
        left: true,
        ..Near::default()
    };
    assert_eq!(of(left), [0x73, 0x43, 0x43, 0x43, 0x43]);
    let above = Near {
        above: true,
        ..Near::default()
    };
    assert_eq!(of(above), [0x34, 0x34, 0x34, 0x34, 0x37]);
    assert_eq!(of(Near::default()), [7; 5]);
}

#[test]
fn a_plane_goes_on_beyond_its_edges() {
    let mut plane = Plane::new([16, 8]);
    for (nth, row) in (0..8).enumerate() {
        let begins = plane.at([0, row]);
        plane.each[begins..begins + 16].fill(nth as i16 + 1);
    }

    plane.repeat_edges::<1>();

    let begins = plane.at([0, 0]);
    assert_eq!(plane.each[begins - 40 * plane.stride - 40], 1);
    assert_eq!(plane.each[begins + 3 * plane.stride + 16 + 40], 4);
    assert_eq!(plane.each[begins + 47 * plane.stride - 1], 8);
}

#[test]
fn a_plane_holds_eight_times_how_far_apart_two_pictures_are() {
    let mut plane = Plane::new([8, 4]);
    let was = vec![100; 16 * 8];
    let mut is = was.clone();
    is[..4].fill(103);
    is[16..20].fill(103);

    plane.measure::<1>(
        &Pair {
            was: &was,
            is: &is,
            stride: 16,
        },
        0,
    );

    let begins = plane.at([0, 0]);
    assert_eq!(plane.each[begins..begins + 4], [24, 24, 0, 0]);
    assert_eq!(plane.each[begins + plane.stride], 0);
}
