use super::leans::leans;
use super::pictures::Smoothing;
use super::{Drawn, Lean, OfFilm, Smaller, Way};
use crate::bits::{Bits, Written, width};
use crate::coarser::{COARSEST, MOST_SHIFT, below, shift_for};

/// What a slice is drawn from.
#[derive(Clone, Copy, Debug, Default, PartialEq, Eq)]
pub(crate) enum Kind {
    /// Nothing but its own picture.
    #[default]
    Alone,
    /// Pictures of one list.
    One,
    /// Pictures of two lists.
    Both,
}

/// What a slice says before its trees.
#[derive(Clone, Debug, Default)]
pub(crate) struct Head {
    pub(crate) is_first: bool,
    /// The number of the tree it begins with.
    pub(crate) address: usize,
    pub(crate) kind: Kind,
    /// The lowest bits of the place of its picture among those shown, or `None` for
    /// one no other before it matters to.
    pub(crate) order: Option<u32>,
    pub(crate) leans: Vec<Lean>,
    /// Whether the luma and the chroma are smoothed by offsets.
    pub(crate) offsets: [bool; 2],
    pub(crate) drawn: Drawn,
    pub(crate) coarseness: i32,
    /// How much coarser the levels of each plane of the chroma are.
    pub(crate) shifts: [i32; 2],
    pub(crate) smoothing: Smoothing,
    /// Whether what it is drawn beside in the slice before is smoothed with it.
    pub(crate) goes_across: bool,
    /// Where its trees begin, in bytes.
    pub(crate) body: usize,
    marks: Marks,
}

#[derive(Clone, Copy, Debug, Default)]
struct Marks {
    set: [usize; 2],
    offsets: [usize; 2],
    coarseness: [usize; 2],
    across: usize,
    rows: usize,
}

impl Head {
    /// Reads the head of a slice whose unit is of the `kind` it says, decoded in one of
    /// the ways `way` knows. `None` where it is one that is not known here.
    pub(crate) fn read<'a>(
        kind: u8,
        plain: &[u8],
        way: impl FnOnce(u32) -> Option<&'a Way>,
    ) -> Option<(Self, &'a Way)> {
        const BEGIN: std::ops::Range<u8> = 16..24;
        const FORGET: std::ops::RangeInclusive<u8> = 19..=20;
        let mut bits = Bits::of(plain);
        let mut head = Self {
            is_first: bits.is_set(),
            ..Self::default()
        };
        bits.skip(usize::from(BEGIN.contains(&kind)));
        let before = bits.at();
        let way = way(bits.small(super::pictures::MOST))?;
        head.marks.set = [before, bits.at()];
        head.read_place(&mut bits, way);
        if !FORGET.contains(&kind) {
            head.read_order(&mut bits, &way.film);
        }
        head.read_drawing(&mut bits, way);
        head.read_end(&mut bits, way);
        (!bits.is_lost()).then_some((head, way))
    }

    fn read_place(&mut self, bits: &mut Bits, Way { film, pictures, .. }: &Way) {
        if !self.is_first {
            let leans = pictures.has_leaning_slices && bits.is_set();
            bits.lose_if(leans);
            let [across, down] = film.trees();
            self.address = bits.number(width(across * down)) as usize;
            bits.lose_if(self.address >= across * down);
        }
        bits.skip(pictures.unused as usize);
        self.kind = match bits.small(3) {
            0 => Kind::Both,
            1 => Kind::One,
            _ => Kind::Alone,
        };
        bits.skip(usize::from(pictures.tells_output));
    }

    fn read_order(&mut self, bits: &mut Bits, film: &OfFilm) {
        self.order = Some(bits.number(film.order_width));
        self.leans = if bits.is_set() {
            let number = bits.number(width(film.leans.len().max(1)));
            film.leans.get(number as usize).cloned().unwrap_or_default()
        } else {
            leans(bits, &film.leans, true)
        };
        if let Some(count) = film.long {
            let listed = if count > 0 { bits.small(count + 1) } else { 0 };
            let told = bits.small(u32::MAX);
            bits.lose_if(listed + told > 0);
        }
        let lends = film.lends_vectors && bits.is_set();
        self.drawn.lender = lends.then_some((0, 0));
    }

    fn read_drawing(&mut self, bits: &mut Bits, Way { film, pictures, .. }: &Way) {
        let before = bits.at();
        if film.has_offsets {
            self.offsets = [bits.is_set(), bits.is_set()];
        }
        self.marks.offsets = [before, bits.at()];
        if self.kind == Kind::Alone {
            return;
        }
        let leant_on = self.leans.iter().filter(|lean| lean.is_drawn_from).count();
        let is_both = self.kind == Kind::Both;
        self.drawn.read(bits, pictures, (is_both, leant_on));
    }

    fn read_end(&mut self, bits: &mut Bits, way: &Way) {
        let pictures = &way.pictures;
        let before = bits.at();
        self.coarseness = pictures.coarseness + bits.signed(80);
        bits.lose_if(!(-below(way.film.depth)..=COARSEST).contains(&self.coarseness));
        self.marks.coarseness = [before, bits.at()];
        self.shifts = pictures.shifts;
        if pictures.has_shifts_by_slice {
            for shift in &mut self.shifts {
                *shift += bits.signed(13);
                let mut smaller = way.smaller.iter();
                let is_low = |smaller: &Smaller| shift_for(*shift, smaller.more) < -MOST_SHIFT;
                bits.lose_if(smaller.any(is_low));
            }
        }
        self.read_smoothing(bits, way);
        if pictures.has_rows_apart {
            skip_rows(bits);
        }
        if pictures.has_more_in_slices {
            let more = bits.small(257);
            bits.skip(8 * more as usize);
        }
        self.body = bits.at() / 8 + 1;
    }

    fn read_smoothing(&mut self, bits: &mut Bits, Way { film, pictures, .. }: &Way) {
        self.smoothing = pictures.smoothing;
        if pictures.smoothing.is_told_by_slices && bits.is_set() {
            self.smoothing.read(bits);
        }
        let is_smooth = !self.smoothing.is_off || self.offsets.contains(&true);
        self.marks.across = bits.at();
        self.goes_across = !is_smooth || pictures.smooths_across && bits.is_set();
        let begins_a_row = self.address.is_multiple_of(film.trees()[0].max(1));
        bits.lose_if(!self.goes_across && !begins_a_row);
        self.marks.rows = bits.at();
    }

    /// Whether the luma and the chroma are smoothed by offsets once the slice is `smaller`.
    pub(crate) fn offsets_left(&self, smaller: Smaller) -> [bool; 2] {
        [false, self.offsets[1] && smaller.keeps_chroma()]
    }

    /// What is said of this head before the trees of a `smaller` slice with levels
    /// `coarseness` coarse, whose rows of trees take `rows` bytes each, where the film's was
    /// decoded in `way`.
    pub(crate) fn told_again(
        &self,
        (plain, way): (&[u8], &Way),
        (smaller, coarseness): (Smaller, i32),
        rows: &[usize],
    ) -> Vec<u8> {
        let offsets = self.offsets_left(smaller);
        let bits = Bits::of(plain);
        let mut written = Written::default();
        written.copy(&bits, (0, self.marks.set[0]));
        written.small(smaller.number);
        written.copy(&bits, (self.marks.set[1], self.marks.offsets[0]));
        if way.film.has_offsets {
            offsets
                .into_iter()
                .for_each(|is_there| written.bit(is_there));
        }
        written.copy(&bits, (self.marks.offsets[1], self.marks.coarseness[0]));
        written.signed(coarseness - way.pictures.coarseness);
        let is_smooth = !self.smoothing.is_off || offsets.contains(&true);
        let ends = [self.marks.across, self.marks.rows][usize::from(is_smooth)];
        written.copy(&bits, (self.marks.coarseness[1], ends));
        if way.pictures.has_rows_apart {
            tell_rows(&mut written, rows);
        }
        if way.pictures.has_more_in_slices {
            written.small(0);
        }
        written.end()
    }
}

fn skip_rows(bits: &mut Bits) {
    let rows = bits.small(1 << 13);
    if rows > 0 {
        let width = bits.small(32) + 1;
        bits.skip((rows * width) as usize);
    }
}

fn tell_rows(written: &mut Written, rows: &[usize]) {
    let count = rows.len().saturating_sub(1);
    written.small(count as u32);
    let Some(longest) = rows[..count].iter().max() else {
        return;
    };
    let width = (longest - 1).max(1).ilog2() + 1;
    written.small(width - 1);
    for row in &rows[..count] {
        written.number(*row as u32 - 1, width);
    }
}

#[cfg(test)]
mod tests;
