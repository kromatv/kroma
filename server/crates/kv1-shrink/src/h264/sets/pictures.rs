use crate::bits::{Bits, Written, last_set};
use crate::coarser::{MOST_SHIFT, more_for};
use crate::sets::Kind;

/// How many sets of a kind a film may have.
pub(crate) const MOST: u32 = 256;

/// What some pictures of a film are decoded by.
#[derive(Clone, Debug, Default, PartialEq)]
pub(crate) struct OfPictures {
    /// The number of the set of the film they go with.
    pub(crate) film: u32,
    pub(crate) tells_halves: bool,
    /// How many pictures each list has where a slice does not say.
    pub(crate) listed: [u32; 2],
    /// Whether the slices drawn from one side weigh what they are drawn from.
    pub(crate) weighs_one: bool,
    pub(crate) both: Both,
    /// How coarse the levels are, where slices say how far they are from it.
    pub(crate) coarseness: i32,
    /// How much coarser the levels of each plane of the chroma are.
    pub(crate) shifts: [i32; 2],
    pub(crate) tells_smoothing: bool,
    pub(crate) may_repeat: bool,
    /// Whether blocks may have levels by squares of eight samples.
    pub(crate) has_eights: bool,
}

/// How much what a part is drawn from weighs where that is two pictures.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) enum Both {
    #[default]
    Evenly,
    AsTold,
    /// By how far away each is shown.
    ByTheirPlaces,
}

/// Where a set says what is said otherwise once its pictures are smaller.
pub(super) struct Marks {
    after_number: usize,
    shifts: [usize; 2],
    /// Where the second shift is, if it is told.
    second: Option<[usize; 2]>,
    end: usize,
}

impl OfPictures {
    /// Whether slices of a kind tell how much what they are drawn from weighs.
    pub(super) fn weighs(&self, kind: Kind) -> bool {
        match kind {
            Kind::Both => self.both == Both::AsTold,
            _ => self.weighs_one,
        }
    }

    /// How much coarser the levels of the luma can become while those of the chroma stay
    /// as they are, or `None` where that is not worth it.
    pub(super) fn more(&self) -> Option<i32> {
        more_for(self.shifts, 0)
    }

    /// The same set as number `number`, for slices whose luma is `more` coarser.
    pub(super) fn smaller(says: &[u8], number: u32, more: i32) -> Option<Vec<u8>> {
        let (_, set, marks) = read(says)?;
        let bits = Bits::of(says);
        let shifts = set.shifts.map(|shift| shift - more);
        let mut written = Written::default();
        written.small(number);
        written.copy(&bits, (marks.after_number, marks.shifts[0]));
        written.signed(shifts[0]);
        let Some([begins, ends]) = marks.second else {
            written.copy(&bits, (marks.shifts[1], marks.end));
            return Some(written.end());
        };
        written.copy(&bits, (marks.shifts[1], begins));
        written.signed(shifts[1]);
        written.copy(&bits, (ends, marks.end));
        Some(written.end())
    }

    fn read_drawing(&mut self, bits: &mut Bits) {
        let is_arithmetic = bits.is_set();
        bits.lose_if(!is_arithmetic);
        self.tells_halves = bits.is_set();
        let is_scattered = bits.small(8) > 0;
        bits.lose_if(is_scattered);
        self.listed = [(); 2].map(|()| bits.small(16) + 1);
        self.weighs_one = bits.is_set();
        self.both = match bits.number(2) {
            0 => Both::Evenly,
            1 => Both::AsTold,
            _ => Both::ByTheirPlaces,
        };
    }

    // Answers where the shift of the chroma is told.
    fn read_levels(&mut self, bits: &mut Bits) -> [usize; 2] {
        self.coarseness = 26 + bits.signed(27);
        bits.signed(27);
        let (shift, place) = read_shift(bits);
        self.shifts = [shift; 2];
        self.tells_smoothing = bits.is_set();
        let stays_apart = bits.is_set();
        bits.lose_if(stays_apart);
        self.may_repeat = bits.is_set();
        place
    }

    // What only some sets say. Answers where the shift of the second chroma is told.
    fn read_more(&mut self, bits: &mut Bits) -> [usize; 2] {
        self.has_eights = bits.is_set();
        let has_scales = bits.is_set();
        bits.lose_if(has_scales);
        let (shift, place) = read_shift(bits);
        self.shifts[1] = shift;
        place
    }
}

// Answers with it where it is told.
fn read_shift(bits: &mut Bits) -> (i32, [usize; 2]) {
    let begins = bits.at();
    (bits.signed(MOST_SHIFT + 1), [begins, bits.at()])
}

/// Reads what a unit says after its first byte: the number of the set, the set, and where
/// it says what. `None` for one of a kind that is not known here.
pub(super) fn read(says: &[u8]) -> Option<(u32, OfPictures, Marks)> {
    let mut bits = Bits::of(says);
    let number = bits.small(MOST);
    let after_number = bits.at();
    let mut set = OfPictures {
        film: bits.small(32),
        ..OfPictures::default()
    };
    set.read_drawing(&mut bits);
    let shifts = set.read_levels(&mut bits);
    let end = last_set(says)?;
    let marks = Marks {
        after_number,
        shifts,
        second: (bits.at() < end).then(|| set.read_more(&mut bits)),
        end,
    };
    (!bits.is_lost()).then_some((number, set, marks))
}
