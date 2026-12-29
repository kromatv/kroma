use super::super::testing::frame;
use super::*;

const HALF: f32 = std::f32::consts::FRAC_1_SQRT_2;

#[test]
fn every_channel_goes_to_the_side_it_is_on() {
    const EXPECTED: [Gains<2>; 10] = [
        [[HALF, 0.0, 0.0, 0.0, 0.0], [HALF, 0.0, 0.0, 0.0, 0.0]],
        [[1.0, 0.0, 0.0, 0.0, 0.0], [0.0, 1.0, 0.0, 0.0, 0.0]],
        [[1.0, 0.0, 0.0, 0.0, 0.0], [0.0, 1.0, 0.0, 0.0, 0.0]],
        [[1.0, 1.0, 0.0, 0.0, 0.0], [1.0, -1.0, 0.0, 0.0, 0.0]],
        [[1.0, 0.0, 0.0, 0.0, 0.0], [0.0, 1.0, 0.0, 0.0, 0.0]],
        [[HALF, 1.0, 0.0, 0.0, 0.0], [HALF, 0.0, 1.0, 0.0, 0.0]],
        [[1.0, 0.0, 0.5, 0.0, 0.0], [0.0, 1.0, 0.5, 0.0, 0.0]],
        [[HALF, 1.0, 0.0, 0.5, 0.0], [HALF, 0.0, 1.0, 0.5, 0.0]],
        [[1.0, 0.0, HALF, 0.0, 0.0], [0.0, 1.0, 0.0, HALF, 0.0]],
        [[HALF, 1.0, 0.0, HALF, 0.0], [HALF, 0.0, 1.0, 0.0, HALF]],
    ];

    for (layout, expected) in EXPECTED.into_iter().enumerate() {
        assert_eq!(
            gains(&Frame { layout, ..frame() }),
            expected,
            "layout {layout}"
        );
    }
}

#[test]
fn what_two_channels_have_in_common_is_heard_on_both_sides() {
    let joined = |layout, is_joined| {
        gains::<2>(&Frame {
            layout,
            is_joined,
            ..frame()
        })
    };

    assert_eq!(joined(2, [true, false])[0][..2], [1.0, 1.0]);
    assert_eq!(joined(2, [true, false])[1][..2], [1.0, -1.0]);
    assert_eq!(joined(9, [false, true])[0], [HALF, 1.0, 0.0, HALF, HALF]);
    assert_eq!(joined(9, [false, true])[1], [HALF, 0.0, 1.0, HALF, -HALF]);
}
