use super::{Adder, Offsets, Told};
use crate::plane::Plane;
use crate::tree::Around;

const SIZE: [usize; 2] = [88, 40];
const TREE: usize = 32;
const ACROSS: usize = SIZE[0].div_ceil(TREE);
const DOWN: usize = SIZE[1].div_ceil(TREE);

fn noise(depth: i32) -> Plane {
    let mut plane = Plane::new(SIZE);
    for (at, sample) in plane.each.iter_mut().enumerate() {
        *sample = ((at + 3) * 7919 % 104_729 % (1 << depth)) as i16;
    }
    plane
}

/// A sample once `offsets` are added to it, as the standard says it is where the trees of
/// each of the `rows` go with no others.
fn wanted(was: &Plane, at: [usize; 2], (offsets, rows): (Offsets, usize), depth: i32) -> i16 {
    let here = was.each[was.at(at)];
    let row = at[1] / rows;
    let more = match offsets {
        Offsets::None => 0,
        Offsets::Bands(from, by) => {
            let nth = ((here >> (depth - 5)) - i16::from(from)).rem_euclid(32);
            by.get(nth as usize).copied().unwrap_or_default()
        }
        Offsets::Edges(way, by) => {
            let [across, down] = [[1, 0], [0, 1], [1, 1], [-1, 1]][usize::from(way)];
            let beside = |by: i32| {
                let at = [at[0] as i32 + by * across, at[1] as i32 + by * down];
                let is_there = (0..2).all(|side| (0..SIZE[side] as i32).contains(&at[side]));
                let is_there = is_there && at[1] as usize / rows == row;
                is_there.then(|| was.each[was.at(at.map(|at| at as usize))])
            };
            match (beside(-1), beside(1)) {
                (Some(one), Some(other)) => match (here - one).signum() + (here - other).signum() {
                    -2 => by[0],
                    -1 => by[1],
                    0 => 0,
                    1 => by[2],
                    _ => by[3],
                },
                _ => 0,
            }
        }
    };
    (here + more).clamp(0, (1 << depth) - 1)
}

#[test]
fn offsets_are_added_as_the_standard_says() {
    for depth in [8, 10] {
        for first in 0..6 {
            let was = noise(depth);
            let by = [7, 3, -4, -7].map(|by| by << (depth - 8));
            let kinds = [
                Offsets::Edges(0, by),
                Offsets::Edges(1, by),
                Offsets::Edges(2, by),
                Offsets::Edges(3, by),
                Offsets::Bands(30, by),
                Offsets::None,
            ];
            let trees = (0..ACROSS * DOWN).map(|tree| kinds[(first + tree) % 6]);
            let mut told = Told::all(ACROSS, trees.collect());
            let is_cut = first % 2 == 1;
            if is_cut {
                told.cut(1);
            }
            let rows = if is_cut { TREE } else { SIZE[1] };
            let mut is = was.clone();

            Adder::default().add(&mut is, &told, (TREE.ilog2(), depth));

            for nth in 0..SIZE[0] * SIZE[1] {
                let at = [nth % SIZE[0], nth / SIZE[0]];
                let offsets = told.of(at.map(|at| at / TREE));
                let wanted = wanted(&was, at, (offsets, rows), depth);
                assert_eq!(is.each[is.at(at)], wanted, "{offsets:?} at {at:?}");
            }
        }
    }
}

#[test]
fn a_tree_says_its_offsets_or_takes_those_of_one_beside_it() {
    let mut told = Told::default();
    told.begin([2, 2]);
    let left = Around {
        left: true,
        ..Around::default()
    };
    let above = Around {
        above: true,
        ..left
    };

    told.learn(([0, 0], Around::default()), &[1, 1, 5, 4, 3, 2, 2]);
    told.learn(([1, 0], left), &[0, 1, 0, 1, 0, 2, 9, 0, 1, 0, 31]);
    let [first, second] = [[0, 0], [1, 0]].map(|at| told.of(at));
    told.learn(
        (
            [0, 1],
            Around {
                left: false,
                ..above
            },
        ),
        &[1],
    );
    told.learn(([1, 1], above), &[0, 1]);

    assert_eq!(first, Offsets::Edges(2, [5, 4, -3, -2]));
    assert_eq!(second, Offsets::Bands(31, [1, 0, -2, 9]));
    assert_eq!([[0, 1], [1, 1]].map(|at| told.of(at)), [first, second]);
}

#[test]
fn a_picture_whose_trees_say_nothing_stays_as_it_is() {
    let mut told = Told::default();
    told.begin([ACROSS, DOWN]);
    told.learn(([0, 0], Around::default()), &[0]);
    let was = noise(8);
    let mut is = was.clone();

    Adder::default().add(&mut is, &told, (TREE.ilog2(), 8));

    assert!(told.is_none());
    assert!(is.each == was.each);
}
