use super::{Coder, States};
use crate::levels::{Levels, Shape, Which, read};

/// How far above its lowest bit the nine bits lie that are compared with the range.
const ABOVE: u32 = 54;
const WIDEST: u32 = 510;

/// The arithmetic code of a slice as it is being read. The lowest bit that is set in
/// `value` says where what was taken from `rest` ends.
#[derive(Clone, Copy)]
pub(crate) struct Code<'a> {
    value: u64,
    range: u32,
    rest: &'a [u8],
}

/// Reads the trees of a slice.
pub(crate) struct Reader<'a> {
    pub(crate) states: States,
    pub(crate) code: Code<'a>,
}

static INVERSE: [u64; 256] = {
    let mut inverse = [0; 256];
    let mut at = 0;
    while at < 256 {
        inverse[at] = (1 << 36) / (256 + at as u64) + 1;
        at += 1;
    }
    inverse
};

impl<'a> Code<'a> {
    /// The code `bytes` begin with, or one that never ends where none begins so.
    pub(crate) fn of(bytes: &'a [u8]) -> Self {
        let (value, rest) = filled(1 << 62, bytes);
        if value >= u64::from(WIDEST) << ABOVE {
            return Self::of(&[]);
        }
        Self {
            value,
            range: WIDEST,
            rest,
        }
    }

    /// The bytes after those the code took, once it came to its end.
    fn after(&self) -> &'a [u8] {
        self.rest
    }

    #[inline(always)]
    fn fill(&mut self) {
        if self.value as u32 == 0 {
            (self.value, self.rest) = filled(self.value, self.rest);
        }
    }

    /// The next flag, whose state is the one at `at` of `states`.
    #[inline(always)]
    pub(crate) fn flag(&mut self, states: &mut States, at: u8) -> bool {
        let rare = states.rare(at, self.range);
        let likely = self.range - rare.range;
        let edge = u64::from(likely) << ABOVE;
        let is_rare = self.value >= edge;
        let longer = likely >> 8 ^ 1;
        let (range, shift) = if is_rare {
            (rare.range, rare.shift)
        } else {
            (likely, longer)
        };
        self.value -= if is_rare { edge } else { 0 };
        states.learn(at, (rare.state, is_rare));
        self.range = range << shift;
        self.value <<= shift;
        self.fill();
        (rare.state & 1 == 1) != is_rare
    }

    /// The next `width` bits no state foresees, 16 at most.
    #[inline(always)]
    pub(crate) fn plain(&mut self, width: u32) -> u32 {
        self.fill();
        let ahead = self.value >> (ABOVE - width);
        let number = (ahead * INVERSE[(self.range & 255) as usize]) >> 36;
        self.value = (self.value - ((number * u64::from(self.range)) << (ABOVE - width))) << width;
        number as u32
    }

    /// The next bit no state foresees.
    #[inline(always)]
    pub(crate) fn bit(&mut self) -> bool {
        self.value <<= 1;
        let edge = u64::from(self.range) << ABOVE;
        let is_set = self.value >= edge;
        self.value -= if is_set { edge } else { 0 };
        self.fill();
        is_set
    }

    /// Whether the code ends here.
    pub(crate) fn ends(&mut self) -> bool {
        self.range -= 2;
        if self.value >= u64::from(self.range) << ABOVE {
            return true;
        }
        if self.range < 256 {
            self.range <<= 1;
            self.value <<= 1;
            self.fill();
        }
        false
    }

    /// The code that begins at the first whole byte after this one, which came to its
    /// end.
    pub(crate) fn next(&self, bytes: &'a [u8]) -> Self {
        Self::of(bytes.get(self.taken(bytes)..).unwrap_or_default())
    }

    /// How many of `bytes`, which this code was read from, it took up to its end.
    pub(crate) fn taken(&self, bytes: &[u8]) -> usize {
        let ahead = ABOVE as usize - 1 - self.value.trailing_zeros() as usize;
        (8 * (bytes.len() - self.after().len()) - ahead).div_ceil(8)
    }
}

// Takes as many whole bytes from `rest` as there is room for below what `value` holds.
#[inline(never)]
fn filled(value: u64, rest: &[u8]) -> (u64, &[u8]) {
    let next = rest
        .first_chunk()
        .map_or(0, |next| u64::from_be_bytes(*next));
    let end = value.trailing_zeros();
    let taken = end & !7;
    let rest = rest.get((taken / 8) as usize..).unwrap_or_default();
    let below = (next >> (64 - taken)) << 1 | 1;
    ((value ^ (1 << end)) | below << (end - taken), rest)
}

impl<'a> Reader<'a> {
    pub(crate) fn new(states: States, bytes: &'a [u8]) -> Self {
        Self {
            states,
            code: Code::of(bytes),
        }
    }
}

impl Coder for Reader<'_> {
    const READS: bool = true;

    #[inline(always)]
    fn flag(&mut self, at: u8, _: bool) -> bool {
        self.code.flag(&mut self.states, at)
    }

    #[inline(always)]
    fn plain(&mut self, width: u32, _: u32) -> u32 {
        self.code.plain(width)
    }

    fn levels(&mut self, shape: &Shape, levels: &mut Levels, _: Which) -> Which {
        read(self, shape, levels)
    }
}
