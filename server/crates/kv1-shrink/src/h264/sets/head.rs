use super::pictures::MOST;
use super::{OfFilm, Order, Way};
use crate::bits::{Bits, Written};
use crate::coarser::COARSEST;
use crate::sets::{Kind, Weight};

/// The kind of the slices of a picture that forgets all those before it.
const ANEW: u8 = 5;

/// What a slice says before its blocks.
#[derive(Clone, Debug, Default)]
pub(crate) struct Head {
    /// The number of the block it begins with.
    pub(crate) first: usize,
    pub(crate) kind: Kind,
    /// Whether its picture forgets all those before it, and whether others may be drawn
    /// from it.
    pub(crate) is_anew: bool,
    pub(crate) is_kept: bool,
    /// The number of its picture among those that are kept.
    pub(crate) number: i32,
    /// The lowest bits of the place of its picture among those shown, and how much
    /// sooner its second half is.
    pub(crate) order: i32,
    pub(crate) sooner: i32,
    /// Whether vectors that are not told are taken from beside a block.
    pub(crate) takes_beside: bool,
    /// How many pictures each list has.
    pub(crate) counts: [usize; 2],
    /// Which pictures are put first in each list: how far the number of each is from the
    /// one before it.
    pub(crate) moved: [Vec<i32>; 2],
    /// How much the luma of each picture of the lists weighs.
    pub(crate) weights: Option<[Vec<Weight>; 2]>,
    /// Which pictures are not kept any more, by how far their numbers are from its own.
    /// The oldest one where that is not told.
    pub(crate) forgets: Option<Vec<i32>>,
    /// Which of the ways its states begin in.
    pub(crate) states: usize,
    pub(crate) coarseness: i32,
    pub(crate) smoothing: Smoothing,
    /// Where its blocks begin, in bytes.
    pub(crate) body: usize,
    marks: Marks,
}

/// How the edges of the blocks of a slice are smoothed.
#[derive(Clone, Copy, Debug, Default, PartialEq)]
pub(crate) struct Smoothing {
    pub(crate) is_off: bool,
    /// Whether those with other slices are left as they are.
    pub(crate) stays_inside: bool,
    /// How much sooner than usual an edge is smoothed, by either measure.
    pub(crate) more: [i32; 2],
}

#[derive(Clone, Copy, Debug, Default)]
struct Marks {
    set: [usize; 2],
    coarseness: [usize; 2],
    end: usize,
}

impl Head {
    /// Reads what a slice says after its first byte, `first`, decoded in one of the ways
    /// `way` knows. `None` where it is one that is not known here.
    pub(crate) fn read<'a>(
        first: u8,
        says: &[u8],
        way: impl FnOnce(u32) -> Option<&'a Way>,
    ) -> Option<(Self, &'a Way)> {
        let mut bits = Bits::of(says);
        let mut head = Self {
            first: bits.small(u32::MAX) as usize,
            is_anew: first & 0x1F == ANEW,
            is_kept: first >> 5 & 3 != 0,
            ..Self::default()
        };
        head.kind = match bits.small(10) % 5 {
            0 => Kind::One,
            1 => Kind::Both,
            kind => {
                bits.lose_if(kind != 2);
                Kind::Alone
            }
        };
        let before = bits.at();
        let way = way(bits.small(MOST))?;
        head.marks.set = [before, bits.at()];
        head.read_place(&mut bits, way);
        head.read_lists(&mut bits, way);
        head.read_forgotten(&mut bits);
        head.read_end(&mut bits, way);
        (!bits.is_lost()).then_some((head, way))
    }

    fn read_place(&mut self, bits: &mut Bits, Way { film, pictures, .. }: &Way) {
        let OfFilm { blocks, .. } = **film;
        bits.lose_if(self.first >= blocks[0] * blocks[1]);
        self.number = bits.number(film.number_width) as i32;
        let is_half = film.may_be_halves && bits.is_set();
        bits.lose_if(is_half);
        if self.is_anew {
            bits.small(1 << 16);
        }
        if let Order::Told { width } = film.order {
            self.order = bits.number(width) as i32;
            if pictures.tells_halves {
                self.sooner = bits.signed(1 << 30).min(0);
            }
        }
        if pictures.may_repeat {
            let is_repeated = bits.small(128) > 0;
            bits.lose_if(is_repeated);
        }
    }

    fn read_lists(&mut self, bits: &mut Bits, Way { pictures, .. }: &Way) {
        let lists = match self.kind {
            Kind::Alone => return,
            Kind::One => 1,
            Kind::Both => 2,
        };
        self.takes_beside = lists == 2 && bits.is_set();
        let tells_counts = bits.is_set();
        let mut counts = pictures.listed;
        if tells_counts {
            let told = counts.iter_mut().take(lists);
            told.for_each(|count| *count = bits.small(16) + 1);
        }
        self.counts =
            [counts[0], if lists == 2 { counts[1] } else { 0 }].map(|count| count as usize);
        for moved in self.moved.iter_mut().take(lists) {
            read_moved(bits, moved);
        }
        let weighs = pictures.weighs(self.kind);
        self.weights = weighs.then(|| read_weights(bits, self.counts));
    }

    fn read_forgotten(&mut self, bits: &mut Bits) {
        if !self.is_kept {
            return;
        }
        if self.is_anew {
            bits.skip(1);
            let stays_long = bits.is_set();
            bits.lose_if(stays_long);
            return;
        }
        if !bits.is_set() {
            return;
        }
        let mut forgets = Vec::new();
        loop {
            match bits.small(7) {
                0 => break,
                way => bits.lose_if(way != 1),
            }
            forgets.push(bits.small(1 << 16) as i32 + 1);
            if bits.is_lost() {
                break;
            }
        }
        self.forgets = Some(forgets);
    }

    fn read_end(&mut self, bits: &mut Bits, Way { pictures, .. }: &Way) {
        if self.kind != Kind::Alone {
            self.states = 1 + bits.small(3) as usize;
        }
        let before = bits.at();
        self.coarseness = pictures.coarseness + bits.signed(52);
        bits.lose_if(!(0..=COARSEST).contains(&self.coarseness));
        self.marks.coarseness = [before, bits.at()];
        if pictures.tells_smoothing {
            self.smoothing = Smoothing::read(bits);
        }
        self.marks.end = bits.at();
        self.body = bits.at().div_ceil(8);
    }

    /// What is said of this head before the blocks of a slice decoded in `way` with
    /// levels `coarseness` coarse.
    pub(crate) fn told_again(&self, says: &[u8], (way, coarseness): (&Way, i32)) -> Vec<u8> {
        let bits = Bits::of(says);
        let mut written = Written::default();
        written.copy(&bits, (0, self.marks.set[0]));
        written.small(way.smaller);
        written.copy(&bits, (self.marks.set[1], self.marks.coarseness[0]));
        written.signed(coarseness - way.pictures.coarseness);
        written.copy(&bits, (self.marks.coarseness[1], self.marks.end));
        written.filled()
    }
}

impl Smoothing {
    fn read(bits: &mut Bits) -> Self {
        let way = bits.small(3);
        let is_off = way == 1;
        let more = if is_off {
            [0; 2]
        } else {
            [(); 2].map(|()| 2 * bits.signed(7))
        };
        Self {
            is_off,
            stays_inside: way == 2,
            more,
        }
    }
}

fn read_moved(bits: &mut Bits, moved: &mut Vec<i32>) {
    if !bits.is_set() {
        return;
    }
    while !bits.is_lost() {
        let sign = match bits.small(6) {
            0 => -1,
            1 => 1,
            way => return bits.lose_if(way != 3),
        };
        moved.push(sign * (bits.small(1 << 17) as i32 + 1));
    }
}

fn read_weights(bits: &mut Bits, counts: [usize; 2]) -> [Vec<Weight>; 2] {
    let [luma, _] = [(); 2].map(|()| bits.small(8) as i32);
    counts.map(|count| {
        let weights = (0..count).map(|_| {
            let mut weight = Weight::of(luma);
            if bits.is_set() {
                weight.by = bits.signed(129);
                weight.more = bits.signed(129);
            }
            if bits.is_set() {
                for _ in 0..4 {
                    bits.signed(129);
                }
            }
            weight
        });
        weights.collect()
    })
}
