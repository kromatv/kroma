use super::Smaller;
use crate::bits::{Bits, Written, last_set};
use crate::coarser::{MORE_CHROMA, MOST_SHIFT, more_for, shift_for};

/// How many sets of a kind a film may have.
pub(super) const MOST: u32 = 64;

/// What some pictures of a film are decoded by.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct OfPictures {
    /// The number of the set of the film they go with.
    pub(crate) film: u32,
    /// Whether slices may lean on the slice before them.
    pub(crate) has_leaning_slices: bool,
    pub(crate) tells_output: bool,
    /// How many bits a slice has that mean nothing.
    pub(crate) unused: u32,
    /// Whether the last sign of a group is told by whether its sizes add up to an
    /// even number.
    pub(crate) hides_signs: bool,
    pub(crate) chooses_states: bool,
    /// How many pictures each list has where a slice does not say.
    pub(crate) listed: [u32; 2],
    /// How coarse the levels are, where slices say how far they are from it.
    pub(crate) coarseness: i32,
    pub(crate) skips_transforms: bool,
    /// The splits below which a block tells its own coarseness, where any may.
    pub(crate) varies: Option<u32>,
    /// How much coarser the levels of each plane of the chroma are.
    pub(crate) shifts: [i32; 2],
    pub(crate) has_shifts_by_slice: bool,
    /// Whether the slices drawn from one side and those drawn from both weigh what
    /// they are drawn from.
    pub(crate) weighs: [bool; 2],
    /// Whether each row of trees can be read apart from the others.
    pub(crate) has_rows_apart: bool,
    pub(crate) smooths_across: bool,
    pub(crate) smoothing: Smoothing,
    pub(crate) reorders: bool,
    /// The size, as an exponent, of the blocks that borrow vectors together.
    pub(crate) together: u32,
    pub(crate) has_more_in_slices: bool,
}

/// What is said of the smoothing of edges.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Smoothing {
    pub(crate) is_told_by_slices: bool,
    pub(crate) is_off: bool,
    /// How much sooner than usual an edge is smoothed, and how much more.
    pub(crate) more: [i32; 2],
}

impl Smoothing {
    /// Reads whether edges are smoothed, and how much more than usual where they are.
    pub(super) fn read(&mut self, bits: &mut Bits) {
        const FARTHEST: i32 = 7;
        self.is_off = bits.is_set();
        self.more = [0; 2];
        if !self.is_off {
            self.more = [(); 2].map(|()| 2 * bits.signed(FARTHEST));
        }
    }
}

/// Where a set says what is said otherwise once its pictures are smaller.
struct Marks {
    after_number: usize,
    hides_signs: usize,
    shifts: [usize; 2],
    end: usize,
}

impl OfPictures {
    /// Reads the plain bytes of a unit after its two first: the number of the set, and
    /// the set. `None` for one of a kind that is not known here.
    pub(crate) fn read(plain: &[u8]) -> Option<(u32, Self)> {
        let (number, set, _) = read(plain)?;
        Some((number, set))
    }

    /// The ways smaller pictures can be decoded, by these numbers: with the chroma as it is,
    /// and with a coarser one. Slices tell its levels with those of the luma, and the set how
    /// far apart both are, so that is a limit to the luma too: `None` where it is not worth it.
    pub(super) fn smaller(&self, numbers: [u32; 2]) -> [Option<Smaller>; 2] {
        [0, 1].map(|nth| {
            let of_chroma = [0, MORE_CHROMA][nth];
            Some(Smaller {
                number: numbers[nth],
                more: [more_for(self.shifts, of_chroma)?, of_chroma],
            })
        })
    }

    /// The same set for smaller pictures, whose slices tell every sign.
    pub(super) fn told_again(plain: &[u8], smaller: Smaller) -> Option<Vec<u8>> {
        let (_, set, marks) = read(plain)?;
        let bits = Bits::of(plain);
        let mut written = Written::default();
        written.small(smaller.number);
        written.copy(&bits, (marks.after_number, marks.hides_signs));
        written.bit(false);
        written.copy(&bits, (marks.hides_signs + 1, marks.shifts[0]));
        for shift in set.shifts {
            written.signed(shift_for(shift, smaller.more));
        }
        written.copy(&bits, (marks.shifts[1], marks.end));
        Some(written.end())
    }

    fn read_levels(&mut self, bits: &mut Bits) -> [usize; 2] {
        self.chooses_states = bits.is_set();
        self.listed = [(); 2].map(|()| bits.small(15) + 1);
        self.coarseness = 26 + bits.signed(39);
        let draws_apart = bits.is_set();
        bits.lose_if(draws_apart);
        self.skips_transforms = bits.is_set();
        self.varies = bits.is_set().then(|| bits.small(4));
        let before = bits.at();
        self.shifts = [(); 2].map(|()| bits.signed(MOST_SHIFT + 1));
        let after = bits.at();
        self.has_shifts_by_slice = bits.is_set();
        self.weighs = [(); 2].map(|()| bits.is_set());
        let [is_kept_whole, has_tiles] = [(); 2].map(|()| bits.is_set());
        bits.lose_if(is_kept_whole || has_tiles);
        self.has_rows_apart = bits.is_set();
        [before, after]
    }

    fn read_rest(&mut self, bits: &mut Bits) {
        self.smooths_across = bits.is_set();
        if bits.is_set() {
            self.smoothing.is_told_by_slices = bits.is_set();
            self.smoothing.read(bits);
        }
        let has_scales = bits.is_set();
        bits.lose_if(has_scales);
        self.reorders = bits.is_set();
        self.together = 2 + bits.small(5);
        self.has_more_in_slices = bits.is_set();
    }
}

fn read(plain: &[u8]) -> Option<(u32, OfPictures, Marks)> {
    let mut bits = Bits::of(plain);
    let number = bits.small(MOST);
    let after_number = bits.at();
    let mut set = OfPictures {
        film: bits.small(16),
        has_leaning_slices: bits.is_set(),
        tells_output: bits.is_set(),
        unused: bits.number(3),
        ..OfPictures::default()
    };
    let hides_signs = bits.at();
    set.hides_signs = bits.is_set();
    let shifts = set.read_levels(&mut bits);
    set.read_rest(&mut bits);
    let marks = Marks {
        after_number,
        hides_signs,
        shifts,
        end: last_set(plain)?,
    };
    (!bits.is_lost()).then_some((number, set, marks))
}
