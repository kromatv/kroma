use super::{Coder, States};

/// The arithmetic code of a slice as it is being written: `low` has `held` bits above
/// the ten the range goes over.
#[derive(Clone, Copy)]
pub(crate) struct Said {
    low: u64,
    range: u32,
    held: i32,
}

/// Writes the trees of a slice.
pub(crate) struct Writer {
    pub(crate) states: States,
    pub(crate) said: Said,
    pub(crate) bytes: Vec<u8>,
}

/// What a writer says, taken out of it for as long as many flags in a row are written.
pub(crate) struct Saying<'a> {
    said: Said,
    writer: &'a mut Writer,
}

const NOTHING: Said = Said {
    low: 0,
    range: 510,
    held: -1,
};

impl Said {
    /// Writes a flag whose state is the one at `at` of `states`.
    #[inline(always)]
    pub(crate) fn flag(
        &mut self,
        (states, bytes): (&mut States, &mut Vec<u8>),
        at: impl Into<usize>,
        is_set: bool,
    ) {
        let at = at.into();
        let rare = states.rare(at, self.range);
        let likely = self.range - rare.range;
        let is_rare = (rare.state & 1 == 1) != is_set;
        self.low += u64::from(if is_rare { likely } else { 0 });
        let longer = likely >> 8 ^ 1;
        let (range, shift) = if is_rare {
            (rare.range, rare.shift)
        } else {
            (likely, longer)
        };
        states.learn(at, (rare.state, is_rare));
        self.range = range << shift;
        self.low <<= shift;
        self.held += shift as i32;
        self.put(bytes);
    }

    /// Writes a number of `width` bits no state foresees.
    #[inline(always)]
    pub(crate) fn plain(&mut self, bytes: &mut Vec<u8>, width: u32, number: u32) {
        self.low = (self.low << width) + u64::from(self.range) * u64::from(number);
        self.held += width as i32;
        self.put(bytes);
    }

    #[inline(always)]
    fn put(&mut self, bytes: &mut Vec<u8>) {
        if self.held >= 32 {
            *self = self.put_four(bytes);
        }
    }

    #[inline(never)]
    fn put_four(self, bytes: &mut Vec<u8>) -> Self {
        let left = self.held + 10 - 32;
        let four = self.low >> left;
        if four >> 32 != 0 {
            carry(bytes);
        }
        bytes.extend_from_slice(&(four as u32).to_be_bytes());
        Self {
            low: self.low & ((1 << left) - 1),
            held: self.held - 32,
            ..self
        }
    }
}

#[cold]
fn carry(bytes: &mut [u8]) {
    for byte in bytes.iter_mut().rev() {
        *byte = byte.wrapping_add(1);
        if *byte != 0 {
            return;
        }
    }
}

impl Writer {
    pub(crate) fn new(states: States) -> Self {
        Self {
            states,
            said: NOTHING,
            bytes: Vec::new(),
        }
    }

    /// Says whether the code ends here.
    pub(crate) fn end_if(&mut self, ends: bool) {
        if ends {
            return self.end();
        }
        self.said.range -= 2;
        if self.said.range < 256 {
            self.said.range <<= 1;
            self.said.low <<= 1;
            self.said.held += 1;
            self.said.put(&mut self.bytes);
        }
    }

    // What comes after it begins with a whole byte.
    fn end(&mut self) {
        let held = self.said.held + 10;
        let filling = held.wrapping_neg().rem_euclid(8);
        let last = ((self.said.low + u64::from(self.said.range) - 2) | 1) << filling;
        let bits = held + filling;
        if last >> bits != 0 {
            carry(&mut self.bytes);
        }
        let bytes = last.to_be_bytes();
        self.bytes
            .extend_from_slice(&bytes[8 - bits as usize / 8..]);
        self.said = NOTHING;
    }
}

impl<'a> Saying<'a> {
    #[inline(always)]
    pub(crate) fn of(writer: &'a mut Writer) -> Self {
        Self {
            said: writer.said,
            writer,
        }
    }

    #[inline(always)]
    pub(crate) fn flag(&mut self, at: impl Into<usize>, is_set: bool) {
        let Writer { states, bytes, .. } = &mut *self.writer;
        self.said.flag((states, bytes), at, is_set);
    }

    #[inline(always)]
    pub(crate) fn plain(&mut self, width: u32, number: u32) {
        self.said.plain(&mut self.writer.bytes, width, number);
    }

    #[inline(always)]
    pub(crate) fn end(self) {
        self.writer.said = self.said;
    }
}

impl Coder for Writer {
    const READS: bool = false;

    #[inline(always)]
    fn flag(&mut self, at: impl Into<usize>, is_set: bool) -> bool {
        self.said
            .flag((&mut self.states, &mut self.bytes), at, is_set);
        is_set
    }

    #[inline(always)]
    fn plain(&mut self, width: u32, number: u32) -> u32 {
        self.said.plain(&mut self.bytes, width, number);
        number
    }

    #[inline(always)]
    fn ends(&mut self, ends: bool) -> bool {
        self.end_if(ends);
        ends
    }
}
