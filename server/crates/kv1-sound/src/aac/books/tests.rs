use super::*;

// The code of each pair of numbers takes as many bits as its place says.
static PAIRS: [(u8, u32); 9] = [
    (0, 0),
    (1, 0),
    (2, 0),
    (3, 0),
    (4, 0),
    (5, 0),
    (6, 0),
    (7, 0),
    (8, 0),
];

#[test]
fn the_signs_are_in_a_code_or_come_after_it() {
    const LINES: [i32; 4] = [-1, 1, 0, 0];

    let within = signed(&PAIRS, 2, 3).cost::<2>(&LINES);
    let after = unsigned(&PAIRS, 2, 3).cost::<2>(&LINES);

    assert_eq!(within, 2 + 4);
    assert_eq!(after, 4 + 2);
}
