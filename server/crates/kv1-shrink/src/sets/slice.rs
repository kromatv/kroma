use super::leans::leans;
use super::{Drawn, Lean, OfFilm, OfPictures, Way};
use crate::bits::{Bits, Written, width};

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
    /// Where its trees begin, in bytes.
    pub(crate) body: usize,
    marks: Marks,
}

#[derive(Clone, Copy, Debug, Default)]
struct Marks {
    set: [usize; 2],
    coarseness: [usize; 2],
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
        head.read_end(&mut bits, &way.pictures);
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
        if film.has_offsets {
            self.offsets = [bits.is_set(), bits.is_set()];
        }
        if self.kind == Kind::Alone {
            return;
        }
        let leant_on = self.leans.iter().filter(|lean| lean.is_drawn_from).count();
        let is_both = self.kind == Kind::Both;
        self.drawn.read(bits, pictures, (is_both, leant_on));
    }

    fn read_end(&mut self, bits: &mut Bits, pictures: &OfPictures) {
        let before = bits.at();
        self.coarseness = pictures.coarseness + bits.signed(80);
        self.marks.coarseness = [before, bits.at()];
        self.shifts = pictures.shifts;
        if pictures.has_shifts_by_slice {
            self.shifts
                .iter_mut()
                .for_each(|shift| *shift += bits.signed(13));
        }
        let is_smooth = is_smoothed(bits, pictures) || self.offsets.contains(&true);
        bits.skip(usize::from(pictures.smooths_across && is_smooth));
        self.marks.rows = bits.at();
        if pictures.has_rows_apart {
            skip_rows(bits);
        }
        if pictures.has_more_in_slices {
            let more = bits.small(257);
            bits.skip(8 * more as usize);
        }
        self.body = bits.at() / 8 + 1;
    }

    /// What is said of this head before the trees of a slice decoded in `way` with
    /// levels `coarseness` coarse, whose rows of trees take `rows` bytes each, and what
    /// it is told after its rows.
    pub(crate) fn told_again(
        &self,
        plain: &[u8],
        (way, coarseness): (&Way, i32),
        rows: &[usize],
    ) -> Vec<u8> {
        let bits = Bits::of(plain);
        let mut written = Written::default();
        written.copy(&bits, (0, self.marks.set[0]));
        written.small(way.smaller);
        written.copy(&bits, (self.marks.set[1], self.marks.coarseness[0]));
        written.signed(coarseness - way.pictures.coarseness);
        written.copy(&bits, (self.marks.coarseness[1], self.marks.rows));
        if way.pictures.has_rows_apart {
            tell_rows(&mut written, rows);
        }
        if way.pictures.has_more_in_slices {
            written.small(0);
        }
        written.end()
    }
}

/// Whether the edges of the blocks of a slice are smoothed.
fn is_smoothed(bits: &mut Bits, pictures: &OfPictures) -> bool {
    let is_told = pictures.smoothing.is_told_by_slices && bits.is_set();
    if !is_told {
        return !pictures.smoothing.is_off;
    }
    let is_off = bits.is_set();
    bits.skip_small(if is_off { 0 } else { 2 });
    !is_off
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
