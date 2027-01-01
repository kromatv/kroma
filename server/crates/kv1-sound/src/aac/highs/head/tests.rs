use super::*;
use crate::aac::highs::testing::HEAD;
use crate::bits::testing::written;

fn read(fields: &[(u32, u32)]) -> Head {
    Head::read(&mut Bits::at(&written(fields), 0))
}

#[test]
fn what_a_track_does_not_tell_is_as_most_have_it() {
    let head = read(&[(1, 1), (3, 4), (9, 4), (6, 3), (0b11, 2), (0, 2)]);

    let cut = Cut {
        first: 3,
        last: 9,
        skipped: 6,
        scale: 2,
        is_altered: true,
        noise: 2,
    };
    let limits = Limits {
        bands: 2,
        most: 2,
        is_each_apart: true,
        is_sharp: true,
    };
    let usual = Head {
        is_coarse: true,
        cut,
        limits,
    };
    assert_eq!(head, usual);
}

#[test]
fn what_it_does_tell_is_taken_from_it() {
    let bands = read(&[(0, 1 + 4 + 4 + 3 + 2), (0b10, 2), (1, 2), (0, 1), (3, 2)]);
    let limits = read(&[
        (0, 1 + 4 + 4 + 3 + 2),
        (0b01, 2),
        (3, 2),
        (0, 2),
        (0, 1),
        (1, 1),
    ]);

    let Cut {
        scale,
        is_altered,
        noise,
        ..
    } = bands.cut;
    assert_eq!((scale, is_altered, noise), (1, false, 3));
    assert_eq!(bands.limits, read(&[(0, 16)]).limits);
    assert_eq!(limits.cut, read(&[(0, 16)]).cut);
    let Limits {
        bands,
        most,
        is_each_apart,
        is_sharp,
    } = limits.limits;
    assert_eq!((bands, most, is_each_apart, is_sharp), (3, 0, false, true));
}

#[test]
fn it_ends_where_it_says() {
    let told = written(&[&HEAD[..], &[(1, 1)]].concat());
    let mut bits = Bits::at(&told, 0);

    Head::read(&mut bits);

    assert!(bits.flag());
}
