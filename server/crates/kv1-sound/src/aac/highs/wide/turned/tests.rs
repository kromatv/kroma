use super::*;

const LOUDER: [f32; 7] = [-50.0, -18.0, -7.0, 0.0, 2.0, 14.0, 25.0];
/// What the tables of the standard come to for 7 decibels and 0.60092, both ways.
const EVEN: Turn = [1.257_503, 0.442_251, 0.293_276, -0.370_255];
const MOSTLY: Turn = [1.284_785, 0.390_936, -0.129_04, 0.424_081];
const ALIKE: [f32; 5] = [1.0, 0.937, 0.600_92, 0.367_64, 0.05];

fn assert_near(turn: Turn, expected: Turn) {
    let is_near = turn
        .iter()
        .zip(&expected)
        .all(|(a, b)| (a - b).abs() < 1e-4);
    assert!(is_near, "{turn:?}, not {expected:?}");
}

// How loud both are, by how many decibels the left is louder, and how alike they are.
fn of([left, right, echo_left, echo_right]: Turn) -> [f32; 3] {
    let (loud_left, loud_right) = (left.hypot(echo_left), right.hypot(echo_right));
    [
        loud_left.hypot(loud_right),
        20.0 * (loud_left / loud_right).log10(),
        (left * right + echo_left * echo_right) / (loud_left * loud_right),
    ]
}

#[test]
fn two_sides_are_as_loud_and_as_alike_as_told_both_ways() {
    for (louder, alike) in LOUDER
        .iter()
        .flat_map(|louder| ALIKE.map(|alike| (*louder, alike)))
    {
        for way in [Way::Even, Way::Mostly] {
            let [both, by, near] = of(turn((louder, alike), way));

            assert!((both - SQRT_2).abs() < 1e-3, "{both} at {louder}, {alike}");
            assert!((by - louder).abs() < 0.05, "{by}, not {louder}");
            assert!((near - alike).abs() < 2e-3, "{near}, not {alike}");
        }
    }
}

#[test]
fn the_numbers_are_those_of_the_standard() {
    let even = turn((7.0, 0.600_92), Way::Even);
    let mostly = turn((7.0, 0.600_92), Way::Mostly);

    assert_near(even, EVEN);
    assert_near(mostly, MOSTLY);
}

#[test]
fn sides_that_are_the_other_way_round_are_all_echo_or_none_alike() {
    let even = turn((0.0, -1.0), Way::Even);
    let mostly = turn((0.0, -1.0), Way::Mostly);

    assert_near(even, [0.0, 0.0, 1.0, -1.0]);
    assert!((of(mostly)[2] - 0.05).abs() < 1e-3);
}
