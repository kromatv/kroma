type Quarters = [u8; 4];

/// How a block is cut into parts that move on their own.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Cut {
    #[default]
    Whole,
    /// Into two halves, one above the other.
    Across,
    /// Into two halves beside each other.
    Down,
    Quarters,
    /// A quarter of the way from the top, from the bottom, from the left, from the
    /// right.
    High,
    Low,
    Left,
    Right,
}

impl Cut {
    /// Where the parts of each begin and how large they are, in quarters of the block.
    const PARTS: [&[Quarters]; 8] = [
        &[[0, 0, 4, 4]],
        &[[0, 0, 4, 2], [0, 2, 4, 2]],
        &[[0, 0, 2, 4], [2, 0, 2, 4]],
        &[[0, 0, 2, 2], [2, 0, 2, 2], [0, 2, 2, 2], [2, 2, 2, 2]],
        &[[0, 0, 4, 1], [0, 1, 4, 3]],
        &[[0, 0, 4, 3], [0, 3, 4, 1]],
        &[[0, 0, 1, 4], [1, 0, 3, 4]],
        &[[0, 0, 3, 4], [3, 0, 1, 4]],
    ];

    pub(super) fn parts(self) -> &'static [Quarters] {
        Self::PARTS[self as usize]
    }

    /// Whether it leaves one part above another.
    pub(crate) fn is_across(self) -> bool {
        matches!(self, Self::Across | Self::High | Self::Low)
    }

    /// Whether it leaves two parts as large.
    pub(super) fn is_half(self) -> bool {
        matches!(self, Self::Across | Self::Down)
    }

    /// One into two parts as large.
    pub(super) fn half(is_across: bool) -> Self {
        if is_across { Self::Across } else { Self::Down }
    }

    /// One into two parts that are not as large, whose smaller one is the second where
    /// it `is_far`.
    pub(super) fn uneven([is_across, is_far]: [bool; 2]) -> Self {
        match (is_across, is_far) {
            (true, false) => Self::High,
            (true, true) => Self::Low,
            (false, false) => Self::Left,
            (false, true) => Self::Right,
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const ALL: [Cut; 8] = [
        Cut::Whole,
        Cut::Across,
        Cut::Down,
        Cut::Quarters,
        Cut::High,
        Cut::Low,
        Cut::Left,
        Cut::Right,
    ];

    #[test]
    fn the_parts_of_a_block_cover_it_once() {
        for cut in ALL {
            let mut covered = [0; 16];
            for [across, down, wide, high] in cut.parts() {
                for at in 0..wide * high {
                    covered[usize::from((down + at / wide) * 4 + across + at % wide)] += 1;
                }
            }

            assert_eq!(covered, [1; 16], "{cut:?}");
        }
    }

    #[test]
    fn a_cut_is_told_by_its_direction_and_its_smaller_part() {
        let uneven = [[true, false], [true, true], [false, false], [false, true]];

        assert_eq!(
            uneven.map(Cut::uneven),
            [Cut::High, Cut::Low, Cut::Left, Cut::Right]
        );
        assert_eq!([true, false].map(Cut::half), [Cut::Across, Cut::Down]);
        assert_eq!(
            ALL.map(Cut::is_across),
            [false, true, false, false, true, true, false, false]
        );
        assert_eq!(
            ALL.map(Cut::is_half),
            [false, true, true, false, false, false, false, false]
        );
    }
}
