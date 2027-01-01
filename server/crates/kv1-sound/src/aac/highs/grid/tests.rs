use super::*;
use crate::bits::testing::written;

fn read(fields: &[(u32, u32)]) -> Option<Grid> {
    Grid::read(&mut Bits::at(&written(fields), 0))
}

// When each part, the noise and a sudden sound begin.
fn times(fields: &[(u32, u32)]) -> (Vec<usize>, Vec<usize>, Option<usize>) {
    let grid = read(fields).expect("a grid");
    (grid.edges, grid.noise, grid.sudden)
}

#[test]
fn a_frame_may_be_cut_in_even_parts() {
    let [one, two, four] = [0, 1, 2].map(|parts| read(&[(0, 2), (parts, 2), (1, 1)]));

    let one = one.expect("a grid");
    assert_eq!(
        (&one.edges[..], &one.noise[..]),
        (&[0, 16][..], &[0, 16][..])
    );
    assert_eq!(
        (one.is_fine, one.sudden, one.is_whole),
        (vec![true], None, true)
    );
    let two = two.expect("a grid");
    assert_eq!(
        (&two.edges[..], &two.noise[..]),
        (&[0, 8, 16][..], &[0, 8, 16][..])
    );
    assert_eq!((two.is_fine.len(), two.is_whole), (2, false));
    let four = four.expect("a grid");
    assert_eq!(
        (&four.edges[..], &four.noise[..]),
        (&[0, 4, 8, 12, 16][..], &[0, 8, 16][..])
    );
}

#[test]
fn a_frame_may_end_in_the_next_and_is_told_from_its_end() {
    const PARTS: [(u32, u32); 5] = [(1, 2), (2, 2), (2, 2), (1, 2), (0, 2)];
    const FINE: (u32, u32) = (0b100, 3);
    let with = |pointer| [&PARTS[..], &[(pointer, 2), FINE]].concat();

    let sudden = [0, 1, 2, 3].map(|pointer| times(&with(pointer)));

    let edges = || vec![0, 12, 14, 18];
    assert_eq!(sudden[0], (edges(), vec![0, 14, 18], None));
    assert_eq!(sudden[1], (edges(), vec![0, 14, 18], Some(3)));
    assert_eq!(sudden[2], (edges(), vec![0, 14, 18], Some(2)));
    assert_eq!(sudden[3], (edges(), vec![0, 12, 18], Some(1)));
    let fine = read(&with(0)).expect("a grid").is_fine;
    assert_eq!(fine, [false, false, true]);
}

#[test]
fn a_frame_may_begin_late_and_is_told_from_its_start() {
    const PARTS: [(u32, u32); 5] = [(2, 2), (1, 2), (2, 2), (0, 2), (1, 2)];
    const FINE: (u32, u32) = (0b100, 3);
    let with = |pointer| [&PARTS[..], &[(pointer, 2), FINE]].concat();

    let sudden = [0, 1, 2, 3].map(|pointer| times(&with(pointer)));

    let edges = || vec![1, 3, 7, 16];
    assert_eq!(sudden[0], (edges(), vec![1, 3, 16], None));
    assert_eq!(sudden[1], (edges(), vec![1, 7, 16], None));
    assert_eq!(sudden[2], (edges(), vec![1, 3, 16], Some(1)));
    assert_eq!(sudden[3], (edges(), vec![1, 7, 16], Some(2)));
    let fine = read(&with(0)).expect("a grid").is_fine;
    assert_eq!(fine, [true, false, false]);
}

#[test]
fn a_frame_may_be_told_from_both_sides() {
    const PARTS: [(u32, u32); 7] = [(3, 2), (1, 2), (3, 2), (1, 2), (1, 2), (0, 2), (1, 2)];
    const FINE: (u32, u32) = (0b100, 3);

    let grid = read(&[&PARTS[..], &[(2, 2), FINE]].concat()).expect("a grid");

    assert_eq!(grid.edges, [1, 3, 15, 19]);
    assert_eq!(grid.noise, [1, 15, 19]);
    assert_eq!(grid.sudden, Some(2));
    assert_eq!(grid.is_fine, [true, false, false]);
}

#[test]
fn a_grid_that_cannot_be_is_damage() {
    let many_even_parts = [(0, 2), (3, 2), (0, 1)];
    let past_the_parts = [(1, 2), (0, 2), (1, 2), (0, 2), (3, 2), (0, 2)];
    let edges_that_cross = [(1, 2), (0, 2), (2, 2), (3, 2), (3, 2), (0, 2), (0, 3)];
    let many_parts = [
        (3, 2),
        (0, 2),
        (0, 2),
        (2, 2),
        (3, 2),
        (0, 2 * 5),
        (0, 3),
        (0, 6),
    ];
    let as_many_as_there_may_be = [
        (3, 2),
        (0, 2),
        (0, 2),
        (2, 2),
        (2, 2),
        (0, 2 * 4),
        (0, 3),
        (0, 5),
    ];

    assert_eq!(read(&many_even_parts), None);
    assert_eq!(read(&past_the_parts), None);
    assert_eq!(read(&edges_that_cross), None);
    assert_eq!(read(&many_parts), None);
    let most = read(&as_many_as_there_may_be).expect("a grid");
    assert_eq!(most.edges, [0, 2, 4, 12, 14, 16]);
}
