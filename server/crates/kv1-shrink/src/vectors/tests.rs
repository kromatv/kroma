use super::*;
use crate::tree::{Cut, Square};

const SIZE: [i32; 2] = [64, 64];

fn part(at: [i16; 2], size: [u8; 2]) -> Part {
    Part {
        at,
        size,
        lists: 1,
        ..Part::default()
    }
}

fn motion(vector: [i16; 2], number: i8) -> Motion {
    Motion {
        vectors: [vector, [0; 2]],
        numbers: [number, 0],
        lists: 1,
        ..Motion::default()
    }
}

struct Lab {
    drawn: Drawn,
    lists: [Vec<i32>; 2],
    motions: Motions,
}

impl Lab {
    /// Picture 8, drawn from pictures 7 and 4.
    fn new() -> Self {
        let mut motions = Motions::default();
        motions.begin(8, SIZE);
        Self {
            drawn: Drawn {
                counts: [2, 0],
                lenders: 5,
                ..Drawn::default()
            },
            lists: [vec![7, 4], Vec::new()],
            motions,
        }
    }

    fn vectors<'a>(&'a self, lender: Option<&'a Motions>) -> Vectors<'a> {
        Vectors {
            drawn: &self.drawn,
            kind: Kind::One,
            sizes: [2, 6],
            picture: SIZE,
            order: 8,
            lists: &self.lists,
            is_forward: true,
            lender,
            around: Around::default(),
            tree: [0; 2],
            is_one_slice: true,
        }
    }

    fn of(&self, part: &Part, lender: Option<&Motions>) -> Motion {
        let mut block = Block::default();
        block.square = Square {
            at: part.at,
            size: 4,
            depth: 0,
        };
        self.vectors(lender).of(&self.motions, &block, (0, part))
    }
}

#[test]
fn a_vector_is_stretched_to_the_picture_it_is_to_reach() {
    assert_eq!(stretched([8, -8], 2, 1), [4, -4]);
    assert_eq!(stretched([8, -8], 2, -1), [-4, 4]);
    assert_eq!(stretched([5, 9], 1, 3), [15, 27]);
    assert_eq!(stretched([5, 9], 3, 3), [5, 9]);
    assert_eq!(stretched([30_000, -30_000], 1, 8), [i16::MAX, i16::MIN]);
}

#[test]
fn a_vector_told_is_added_to_the_one_foreseen() {
    let mut lab = Lab::new();
    lab.motions.keep([0, 16], [16, 16], motion([12, -4], 0));
    let mut told = part([16, 16], [16, 16]);
    told.more[0] = [3, 1];

    let same_picture = lab.of(&told, None);
    told.numbers[0] = 1;
    let farther_picture = lab.of(&told, None);
    told.is_second[0] = true;
    let second = lab.of(&told, None);

    assert_eq!(same_picture.vectors[0], [15, -3]);
    assert_eq!(farther_picture.vectors[0], [51, -15]);
    assert_eq!(second.vectors[0], [3, 1]);
    assert_eq!(second.numbers[0], 1);
}

#[test]
fn a_part_takes_the_motion_of_one_beside_it() {
    let mut lab = Lab::new();
    lab.motions.keep([0, 16], [16, 16], motion([12, -4], 0));
    lab.motions.keep([16, 0], [16, 16], motion([7, 7], 1));
    let mut taker = part([16, 16], [16, 16]);
    let mut take = |number: u8| {
        taker.taken = Some(number);
        let taken = lab.of(&taker, None);
        (taken.vectors[0], taken.numbers[0])
    };

    let all = [0, 1, 2, 3, 4].map(&mut take);

    assert_eq!(
        all,
        [
            ([12, -4], 0),
            ([7, 7], 1),
            ([0, 0], 0),
            ([0, 0], 1),
            ([0, 0], 0)
        ]
    );
}

#[test]
fn a_motion_that_is_the_same_twice_is_offered_once() {
    let mut lab = Lab::new();
    lab.motions.keep([0, 16], [16, 16], motion([12, -4], 0));
    lab.motions.keep([16, 0], [16, 16], motion([12, -4], 0));
    let mut taker = part([16, 16], [16, 16]);
    taker.taken = Some(1);

    assert_eq!(lab.of(&taker, None).vectors[0], [0, 0]);
}

#[test]
fn a_vector_is_borrowed_from_another_picture() {
    let mut lab = Lab::new();
    lab.drawn.lender = Some((0, 0));
    let mut lender = Motions::default();
    lender.begin(7, SIZE);
    lender.lists[0] = vec![5];
    lender.keep([32, 32], [16, 16], motion([20, 40], 0));
    let mut taker = part([16, 16], [16, 16]);
    taker.taken = Some(0);

    let taken = lab.of(&taker, Some(&lender));

    assert_eq!((taken.vectors[0], taken.numbers[0]), ([10, 20], 0));
}

#[test]
fn nothing_is_taken_from_another_slice() {
    let mut lab = Lab::new();
    lab.motions.keep([0, 0], [16, 16], motion([12, -4], 0));
    let mut vectors = lab.vectors(None);
    vectors.is_one_slice = false;
    vectors.sizes[1] = 4;
    vectors.tree = [1, 0];

    let apart = vectors.near(&lab.motions, [15, 15]);
    vectors.around.left = true;
    let together = vectors.near(&lab.motions, [15, 15]);

    assert!(apart.is_none());
    assert_eq!(together.map(|motion| motion.vectors[0]), Some([12, -4]));
}

#[test]
fn motions_kept_for_another_picture_are_forgotten() {
    let mut motions = Motions::default();
    motions.begin(1, SIZE);
    motions.keep([8, 8], [8, 8], motion([1, 2], 0));

    let kept = motions.at([12, 15]).map(|motion| motion.vectors[0]);
    let outside = motions.at([16, 15]);
    motions.begin(2, SIZE);

    assert_eq!(kept, Some([1, 2]));
    assert!(outside.is_none());
    assert!(motions.at([12, 15]).is_none());
}

#[test]
fn a_motion_is_found_wherever_a_later_part_or_picture_looks() {
    let mut motions = Motions::default();
    motions.begin(1, SIZE);

    motions.keep([12, 4], [32, 40], motion([1, 2], 0));

    let is_kept = |at: [i32; 2]| motions.at(at).is_some();
    let lent = [[16, 16], [32, 16], [16, 32], [32, 32]];
    assert!((12..44).all(|across| is_kept([across, 43])));
    assert!((4..44).all(|down| is_kept([43, down])));
    assert!(lent.into_iter().all(is_kept));
    assert!(
        ![[11, 43], [44, 43], [43, 3], [43, 44]]
            .into_iter()
            .any(is_kept)
    );
}

#[test]
fn a_tree_that_is_none_of_those_round_it_lends_nothing() {
    let mut lab = Lab::new();
    lab.motions.keep([0, 32], [16, 16], motion([12, -4], 0));
    let mut vectors = lab.vectors(None);
    vectors.is_one_slice = false;
    vectors.sizes[1] = 4;
    vectors.tree = [1, 1];

    assert!(vectors.near(&lab.motions, [15, 47]).is_none());
}

#[test]
fn a_vector_is_borrowed_from_the_list_that_reaches_the_other_way() {
    let mut lab = Lab::new();
    lab.drawn.lender = Some((0, 0));
    let place = Place {
        at: [16, 16],
        size: [16, 16],
    };
    let lent = |lists: u8, is_forward: bool| {
        let mut lender = Motions::default();
        lender.begin(7, SIZE);
        lender.lists = [vec![6], vec![6]];
        let both = Motion {
            vectors: [[8, 8], [40, 40]],
            lists,
            ..Motion::default()
        };
        lender.keep([32, 32], [16, 16], both);
        let mut vectors = lab.vectors(Some(&lender));
        vectors.is_forward = is_forward;
        vectors.lent(place, (0, 0)).expect("a vector")[0]
    };

    assert_eq!(lent(1, false), 8);
    assert_eq!(lent(2, true), 40);
    assert_eq!(lent(3, true), 8);
    assert_eq!(lent(3, false), 40);
}

#[test]
fn the_parts_of_a_small_block_that_borrow_together_take_the_same_vectors() {
    let mut lab = Lab::new();
    lab.motions.keep([0, 16], [16, 16], motion([12, -4], 0));
    let mut block = Block::default();
    block.square = Square {
        at: [16, 16],
        size: 3,
        depth: 0,
    };
    block.cut = Cut::Down;
    let mut halves = [part([16, 16], [4, 8]), part([20, 16], [4, 8])];
    halves.iter_mut().for_each(|half| half.taken = Some(0));

    let take = |together: u32| {
        let mut vectors = lab.vectors(None);
        vectors.sizes[0] = together;
        [0, 1].map(|nth| {
            vectors
                .of(&lab.motions, &block, (nth, &halves[nth]))
                .vectors[0]
        })
    };

    assert_eq!(take(3), [[12, -4]; 2]);
    assert_eq!(take(2), [[12, -4], [0, 0]]);
}
