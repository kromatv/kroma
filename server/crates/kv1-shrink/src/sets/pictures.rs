use crate::bits::{Bits, Written};

/// How many sets of a kind a film may have.
pub(super) const MOST: u32 = 64;
const FARTHEST_SHIFT: i32 = 13;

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
}

/// Where a set says what is said otherwise once its pictures are smaller.
struct Marks {
    after_number: usize,
    hides_signs: usize,
    end: usize,
}

impl OfPictures {
    /// Reads the plain bytes of a unit after its two first: the number of the set, and
    /// the set. `None` for one of a kind that is not known here.
    pub(crate) fn read(plain: &[u8]) -> Option<(u32, Self)> {
        let (number, set, _) = read(plain)?;
        Some((number, set))
    }

    /// The same set as number `number`, for slices that tell every sign.
    pub(crate) fn telling_signs(plain: &[u8], number: u32) -> Option<Vec<u8>> {
        let (_, _, marks) = read(plain)?;
        let bits = Bits::of(plain);
        let mut written = Written::default();
        written.small(number);
        written.copy(&bits, (marks.after_number, marks.hides_signs));
        written.bit(false);
        written.copy(&bits, (marks.hides_signs + 1, marks.end));
        Some(written.end())
    }

    fn read_levels(&mut self, bits: &mut Bits) {
        self.chooses_states = bits.is_set();
        self.listed = [(); 2].map(|()| bits.small(15) + 1);
        self.coarseness = 26 + bits.signed(39);
        let draws_apart = bits.is_set();
        bits.lose_if(draws_apart);
        self.skips_transforms = bits.is_set();
        self.varies = bits.is_set().then(|| bits.small(4));
        self.shifts = [(); 2].map(|()| bits.signed(FARTHEST_SHIFT));
        self.has_shifts_by_slice = bits.is_set();
        self.weighs = [(); 2].map(|()| bits.is_set());
        let [is_kept_whole, has_tiles] = [(); 2].map(|()| bits.is_set());
        bits.lose_if(is_kept_whole || has_tiles);
        self.has_rows_apart = bits.is_set();
    }

    fn read_rest(&mut self, bits: &mut Bits) {
        self.smooths_across = bits.is_set();
        if bits.is_set() {
            self.smoothing = Smoothing {
                is_told_by_slices: bits.is_set(),
                is_off: bits.is_set(),
            };
            bits.skip_small(if self.smoothing.is_off { 0 } else { 2 });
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
    set.read_levels(&mut bits);
    set.read_rest(&mut bits);
    let marks = Marks {
        after_number,
        hides_signs,
        end: last_set(plain)?,
    };
    (!bits.is_lost()).then_some((number, set, marks))
}

// The place of the last bit that is set, which ends what is said.
fn last_set(plain: &[u8]) -> Option<usize> {
    let zeros = plain.iter().rev().map(|byte| byte.trailing_zeros());
    let mut after = 0;
    let is_last = zeros.inspect(|zeros| after += zeros).any(|zeros| zeros < 8);
    is_last.then(|| 8 * plain.len() - after as usize - 1)
}
