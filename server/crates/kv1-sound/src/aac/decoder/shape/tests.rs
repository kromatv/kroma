use super::*;
use crate::bits::testing::written;

fn read(fields: &[(u32, u32)]) -> Option<Shape> {
    let head = [(0, 1)];
    let told = written(&[&head, fields].concat());
    Shape::read(&mut Bits::at(&told, 0), Ruler::of(48_000, false))
}

#[test]
fn a_long_block_has_its_bands_one_after_the_other() {
    let shape = read(&[(3, 2), (1, 1), (12, 6), (0, 1)]).expect("a shape");

    let places: Vec<_> = shape
        .cells()
        .flat_map(|cell| cell.places().collect::<Vec<_>>())
        .collect();

    assert!(shape.is_kaiser && shape.window == Window::Stop);
    assert_eq!((places.len(), shape.groups()), (12, 1));
    assert_eq!(places[..2], [0..4, 4..8]);
    assert_eq!(places[11], 48..56);
}

#[test]
fn short_blocks_of_a_group_share_their_bands() {
    let shape = read(&[(2, 2), (0, 1), (2, 4), (0b1100000, 7)]).expect("a shape");

    let places: Vec<Vec<_>> = shape.cells().map(|cell| cell.places().collect()).collect();

    assert_eq!((shape.groups(), shape.blocks()), (6, (8, 128)));
    assert_eq!(places[0], [0..4, 128..132, 256..260]);
    assert_eq!(places[1], [4..8, 132..136, 260..264]);
    assert_eq!([places[2].len(), places[11].len()], [1, 1]);
    assert_eq!([&places[2][0], &places[11][0]], [&(384..388), &(900..904)]);
}

#[test]
fn there_are_no_more_bands_than_the_rate_has() {
    let long = |bands| read(&[(0, 2), (0, 1), (bands, 6), (0, 1)]).is_some();
    let short = |bands| read(&[(2, 2), (0, 1), (bands, 4), (0, 7)]).is_some();

    assert_eq!([long(49), long(50)], [true, false]);
    assert_eq!([short(14), short(15)], [true, false]);
}

#[test]
fn lines_told_by_those_of_the_frame_before_are_not_read() {
    assert!(read(&[(0, 2), (0, 1), (10, 6), (1, 1)]).is_none());
}
