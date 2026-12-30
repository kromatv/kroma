use super::OfPictures;
use crate::bits::{Bits, width};

/// The most pictures one is drawn from on a side.
const MOST_LISTED: u32 = 16;

/// How a slice is drawn from other pictures.
#[derive(Clone, Debug, Default)]
pub(crate) struct Drawn {
    /// How many pictures each list has.
    pub(crate) counts: [usize; 2],
    /// The pictures of each list by their numbers among those that may be in it, for
    /// a list that is not in their order.
    pub(crate) chosen: [Option<Vec<usize>>; 2],
    /// Whether the second of two vectors is always the one that was foreseen.
    pub(crate) foresees_second: bool,
    pub(crate) swaps_states: bool,
    /// The list and the number in it of the picture vectors are taken from.
    pub(crate) lender: Option<(usize, usize)>,
    /// How much each plane of each picture of the lists weighs.
    pub(crate) weights: Option<Weights>,
    /// How many vectors there are to borrow from.
    pub(crate) lenders: usize,
}

/// The weights of the pictures of both lists.
type Weights = [Vec<[Weight; 3]>; 2];

/// How much a plane of a picture weighs: `by` of `1 << parts`, and what is added to
/// samples of eight bits.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Weight {
    pub(crate) parts: i32,
    pub(crate) by: i32,
    pub(crate) more: i32,
}

impl Weight {
    /// That of a plane drawn from as it is.
    pub(crate) fn of(parts: i32) -> Self {
        Self {
            parts,
            by: 1 << parts,
            more: 0,
        }
    }

    /// That of a plane of the chroma, of which is told how much more it weighs than this. What
    /// is added to it is told from what keeps its middle where it was.
    fn told(self, bits: &mut Bits) -> Self {
        const FARTHEST: i32 = 129;
        const MIDDLE: i32 = 128;
        let by = self.by + bits.signed(FARTHEST);
        let more = MIDDLE + bits.signed(4 * MIDDLE + 1) - ((MIDDLE * by) >> self.parts);
        Self {
            by,
            more: more.clamp(-MIDDLE, MIDDLE - 1),
            ..self
        }
    }

    pub(crate) fn is_even(self) -> bool {
        self == Self::of(self.parts)
    }
}

impl Drawn {
    /// Reads how a slice is drawn from one list or both, which are made of the pictures
    /// `leant_on`.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits,
        pictures: &OfPictures,
        (is_both, leant_on): (bool, usize),
    ) {
        self.read_lists(bits, pictures, (is_both, leant_on));
        self.foresees_second = is_both && bits.is_set();
        self.swaps_states = pictures.chooses_states && bits.is_set();
        self.read_lender(bits, is_both);
        if pictures.weighs[usize::from(is_both)] {
            self.weights = Some(weights(bits, self.counts));
        }
        self.lenders = 5 - bits.small(5) as usize;
    }

    fn read_lists(
        &mut self,
        bits: &mut Bits,
        pictures: &OfPictures,
        (is_both, leant_on): (bool, usize),
    ) {
        let lists = if is_both { 0..2 } else { 0..1 };
        let is_told = bits.is_set();
        for list in lists.clone() {
            let count = if is_told {
                bits.small(MOST_LISTED) + 1
            } else {
                pictures.listed[list]
            };
            self.counts[list] = count as usize;
        }
        if !pictures.reorders || leant_on < 2 {
            return;
        }
        for list in lists {
            let count = self.counts[list];
            let chosen = bits.is_set().then(|| {
                (0..count)
                    .map(|_| bits.number(width(leant_on)) as usize)
                    .collect()
            });
            self.chosen[list] = chosen;
        }
    }

    fn read_lender(&mut self, bits: &mut Bits, is_both: bool) {
        if self.lender.is_none() {
            return;
        }
        let list = usize::from(is_both && !bits.is_set());
        let count = self.counts[list] as u32;
        let number = if count > 1 { bits.small(count) } else { 0 };
        self.lender = Some((list, number as usize));
    }
}

fn weights(bits: &mut Bits, counts: [usize; 2]) -> Weights {
    let luma = bits.small(8) as i32;
    let chroma = luma + bits.signed(8);
    bits.lose_if(!(0..8).contains(&chroma));
    let parts = [luma.min(7), chroma.clamp(0, 7)];
    counts.map(|count| {
        let told = [(); 2].map(|()| (0..count).map(|_| bits.is_set()).collect::<Vec<bool>>());
        let [lumas, chromas] = told;
        let both = lumas.into_iter().zip(chromas);
        both.map(|both| each_weight(bits, parts, both)).collect()
    })
}

/// How much each plane of a picture weighs.
fn each_weight(
    bits: &mut Bits,
    parts: [i32; 2],
    (has_luma, has_chroma): (bool, bool),
) -> [Weight; 3] {
    const FARTHEST: i32 = 129;
    let [mut luma, chroma] = parts.map(Weight::of);
    if has_luma {
        luma.by += bits.signed(FARTHEST);
        luma.more = bits.signed(FARTHEST);
    }
    let [second, third] = [(); 2].map(|()| {
        if has_chroma {
            chroma.told(bits)
        } else {
            chroma
        }
    });
    [luma, second, third]
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::bits::Written;

    fn read(say: impl Fn(&mut Written), pictures: &OfPictures, of: (bool, usize)) -> (Drawn, bool) {
        let mut written = Written::default();
        say(&mut written);
        let says = written.end();
        let mut bits = Bits::of(&says);
        let mut drawn = Drawn {
            lender: Some((0, 0)),
            ..Drawn::default()
        };
        drawn.read(&mut bits, pictures, of);
        (drawn, bits.is_lost())
    }

    #[test]
    fn lists_are_put_in_the_order_that_is_told() {
        let pictures = OfPictures {
            reorders: true,
            ..OfPictures::default()
        };

        let (drawn, _) = read(
            |says| {
                says.bit(true);
                says.small(1);
                says.small(2);
                says.bit(true);
                says.number(2, 2);
                says.number(0, 2);
                says.bit(false);
                says.bit(true);
                says.bit(false);
                says.small(1);
                says.small(3);
            },
            &pictures,
            (true, 3),
        );

        assert_eq!(drawn.counts, [2, 3]);
        assert_eq!(drawn.chosen, [Some(vec![2, 0]), None]);
        assert!(drawn.foresees_second);
        assert_eq!(drawn.lender, Some((1, 1)));
        assert_eq!(drawn.lenders, 2);
    }

    #[test]
    fn a_list_is_as_long_as_the_film_says_where_the_slice_does_not() {
        let pictures = OfPictures {
            listed: [1, 4],
            ..OfPictures::default()
        };

        let (drawn, _) = read(
            |says| {
                says.bit(false);
                says.small(0);
            },
            &pictures,
            (false, 1),
        );

        assert_eq!(drawn.counts, [1, 0]);
        assert_eq!(drawn.lender, Some((0, 0)));
        assert_eq!(drawn.lenders, 5);
    }

    #[test]
    fn pictures_weigh_as_much_as_is_told() {
        let pictures = OfPictures {
            listed: [2, 1],
            weighs: [true, false],
            ..OfPictures::default()
        };
        let say = |weight: i32| {
            move |says: &mut Written| {
                says.bit(false);
                says.small(0);
                says.small(5);
                says.signed(1);
                for has in [false, true, true, false] {
                    says.bit(has);
                }
                for number in [weight, 0, -32, 9, 16, 0] {
                    says.signed(number);
                }
                says.small(0);
            }
        };

        let (drawn, is_lost) = read(say(16), &pictures, (false, 2));

        let [first, second] = drawn.weights.expect("weights");
        let weighing = |parts: i32, by: i32, more: i32| Weight { parts, by, more };
        let of_chroma = [weighing(6, 80, -32), weighing(6, 32, 73)];
        assert_eq!(first[0], [Weight::of(5), of_chroma[0], of_chroma[1]]);
        assert_eq!(first[1], [weighing(5, 48, 0), Weight::of(6), Weight::of(6)]);
        assert!(second.is_empty());
        assert!(!is_lost);
    }
}
