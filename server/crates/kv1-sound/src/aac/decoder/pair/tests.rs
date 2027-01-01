use super::*;
use crate::aac::LINES;
use crate::bits::testing::written;

const A_BOOK: u8 = 1;
const NONE: u8 = 0;

// What a pair of two bands says it has in common.
fn common(middle: &[(u32, u32)]) -> Option<Common> {
    let shape = [(0, 1), (0, 2), (0, 1), (2, 6), (0, 1)];
    let told = written(&[&shape, middle].concat());
    Common::read(&mut Bits::at(&told, 0), Ruler::of(48_000, false))
}

fn channel(common: &Common, told: [(u8, i32); 2], loud: f32) -> Channel {
    Channel {
        shape: common.shape.clone(),
        told: told.to_vec(),
        lines: vec![loud; LINES],
        filters: Vec::new(),
    }
}

// The first line of either band, on the left and on the right.
fn apart(middle: &[(u32, u32)], [left, right]: [[(u8, i32); 2]; 2]) -> [[f32; 2]; 2] {
    let common = common(middle).expect("what they have in common");
    let mut left = channel(&common, left, 3.0);
    let mut right = channel(&common, right, 1.0);
    common.set_apart([&mut left, &mut right]);
    [0, 4].map(|line| [left.lines[line], right.lines[line]])
}

#[test]
fn the_middle_and_the_sides_become_the_left_and_the_right_where_it_is_told() {
    let lines = [[(A_BOOK, 0), (A_BOOK, 0)]; 2];

    assert_eq!(apart(&[(0, 2)], lines), [[3.0, 1.0], [3.0, 1.0]]);
    assert_eq!(
        apart(&[(1, 2), (0, 1), (1, 1)], lines),
        [[3.0, 1.0], [4.0, 2.0]]
    );
    assert_eq!(apart(&[(2, 2)], lines), [[4.0, 2.0], [4.0, 2.0]]);
    assert!(common(&[(3, 2)]).is_none());
}

#[test]
fn a_band_with_lines_on_one_side_only_is_set_apart_and_noise_is_not() {
    let sides = [[(A_BOOK, 0), (NOISE, 0)], [(NONE, 0), (A_BOOK, 0)]];

    assert_eq!(apart(&[(2, 2)], sides), [[4.0, 2.0], [3.0, 1.0]]);
    let [left, right] = sides;
    assert_eq!(apart(&[(2, 2)], [right, left]), [[4.0, 2.0], [3.0, 1.0]]);
}

#[test]
fn a_band_that_is_the_one_of_the_left_is_as_loud_as_told() {
    let sides = [[(A_BOOK, 0); 2], [(ALIKE, 4), (TURNED, -4)]];

    assert_eq!(apart(&[(0, 2)], sides), [[3.0, 1.5], [3.0, -6.0]]);
}

#[test]
fn it_is_turned_round_where_each_band_is_told_to_be_the_middle() {
    let sides = [[(A_BOOK, 0); 2], [(ALIKE, 0), (TURNED, 0)]];

    assert_eq!(
        apart(&[(1, 2), (1, 1), (1, 1)], sides),
        [[3.0, -3.0], [3.0, 3.0]]
    );
    assert_eq!(apart(&[(2, 2)], sides), [[3.0, 3.0], [3.0, -3.0]]);
}
