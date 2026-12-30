use super::leans::leans;
use super::{Drawn, Lean, OfFilm, OfPictures, Way};
use crate::bits::{Bits, Written, width};
use crate::coarser::{COARSEST, below};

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

    fn read_end(&mut self, bits: &mut Bits, Way { film, pictures, .. }: &Way) {
        let before = bits.at();
        self.coarseness = pictures.coarseness + bits.signed(80);
        bits.lose_if(!(-below(film.depth)..=COARSEST).contains(&self.coarseness));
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

#[cfg(test)]
mod tests {
    use std::sync::Arc;

    use super::super::pictures::Smoothing;
    use super::*;

    const BEGINS_A_FILM: u8 = 20;

    fn is_read(coarseness: i32) -> bool {
        let film = OfFilm {
            depth: 10,
            ..OfFilm::default()
        };
        let way = Way {
            film: Arc::new(film),
            pictures: Arc::default(),
            smaller: 0,
        };
        let mut written = Written::default();
        written.bit(true);
        written.bit(false);
        written.small(0);
        written.small(2);
        written.signed(coarseness);
        Head::read(BEGINS_A_FILM, &written.end(), |_| Some(&way)).is_some()
    }

    #[test]
    fn a_slice_is_as_coarse_as_a_film_may_be_or_is_not_read() {
        assert_eq!([-13, -12, 51, 52].map(is_read), [false, true, true, false]);
    }

    const DRAWN_FROM_ONE: u8 = 1;

    /// One way that lets slices tell all there is, as number 5 of which they are smaller.
    fn telling_all() -> Way {
        let lean = |after: i32| Lean {
            after,
            is_drawn_from: true,
        };
        let film = OfFilm {
            depth: 10,
            order_width: 8,
            leans: vec![vec![lean(-1)], vec![lean(-3)], vec![lean(-1), lean(-2)]],
            long: Some(2),
            ..OfFilm::default()
        };
        let pictures = OfPictures {
            coarseness: 26,
            listed: [1; 2],
            has_shifts_by_slice: true,
            shifts: [1, -1],
            smoothing: Smoothing {
                is_told_by_slices: true,
                is_off: true,
            },
            smooths_across: true,
            has_more_in_slices: true,
            ..OfPictures::default()
        };
        Way {
            film: Arc::new(film),
            pictures: Arc::new(pictures),
            smaller: 5,
        }
    }

    fn telling(long: u32, is_off: bool) -> Vec<u8> {
        let mut written = Written::default();
        written.bit(true);
        [0, 1].into_iter().for_each(|number| written.small(number));
        written.number(77, 8);
        written.bit(true);
        written.number(2, 2);
        [long, 0].into_iter().for_each(|count| written.small(count));
        written.bit(false);
        written.small(0);
        [4, 2, 3]
            .into_iter()
            .for_each(|number| written.signed(number));
        [true, is_off].into_iter().for_each(|bit| written.bit(bit));
        if !is_off {
            [0, 0].into_iter().for_each(|by| written.signed(by));
            written.bit(true);
        }
        written.small(2);
        written.number(0xBEEF, 16);
        written.end()
    }

    #[test]
    fn a_slice_that_tells_all_there_is_tells_it_again_but_for_what_means_nothing() {
        let way = telling_all();

        for is_off in [false, true] {
            let plain = telling(0, is_off);
            let read = |plain: &[u8]| Head::read(DRAWN_FROM_ONE, plain, |_| Some(&way));
            let (head, _) = read(&plain).expect("a head known here");
            let again = head.told_again(&plain, (&way, 40), &[9]);
            let (smaller, _) = read(&again).expect("a head known here");

            assert_eq!((head.order, head.kind), (Some(77), Kind::One));
            assert_eq!(head.leans, way.film.leans[2]);
            assert_eq!((head.coarseness, smaller.coarseness), (30, 40));
            assert_eq!([head.shifts, smaller.shifts], [[3, 2]; 2]);
            assert_eq!([head.body, smaller.body], [plain.len(), again.len()]);
            assert!(again.len() < plain.len());
        }
    }

    #[test]
    fn a_slice_drawn_from_pictures_kept_for_long_is_not_read() {
        let way = telling_all();

        let read = Head::read(DRAWN_FROM_ONE, &telling(1, true), |_| Some(&way));

        assert!(read.is_none());
    }
}
