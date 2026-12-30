//! Numbers of a few bits each, as parameter sets and the heads of slices hold them.

/// Reads bits, from the highest of each byte on. Past the end there are only zeros,
/// and it is lost: what it read means nothing.
#[derive(Clone)]
pub(crate) struct Bits<'a> {
    bytes: &'a [u8],
    at: usize,
    is_lost: bool,
}

impl<'a> Bits<'a> {
    pub(crate) fn of(bytes: &'a [u8]) -> Self {
        Self {
            bytes,
            at: 0,
            is_lost: false,
        }
    }

    /// How many were read.
    pub(crate) fn at(&self) -> usize {
        self.at
    }

    /// Whether more were read than there are, or a number no film holds.
    pub(crate) fn is_lost(&self) -> bool {
        self.is_lost || self.at > 8 * self.bytes.len()
    }

    /// Says that what was read is nothing this can go on with.
    pub(crate) fn lose_if(&mut self, is_unknown: bool) {
        self.is_lost |= is_unknown;
    }

    pub(crate) fn is_set(&mut self) -> bool {
        self.number(1) == 1
    }

    /// The next `width` bits, 32 at most.
    pub(crate) fn number(&mut self, width: u32) -> u32 {
        let from = self.bytes.get(self.at / 8..).unwrap_or_default();
        let eight = std::array::from_fn(|nth| from.get(nth).copied().unwrap_or_default());
        let held = u64::from_be_bytes(eight) << (self.at % 8);
        self.at += width as usize;
        held.checked_shr(u64::BITS - width).unwrap_or_default() as u32
    }

    /// A number written in as few bits as it is small, below `end`.
    pub(crate) fn small(&mut self, end: u32) -> u32 {
        const WIDEST: u32 = 31;
        let width = (0..WIDEST).find(|_| self.is_set()).unwrap_or(WIDEST);
        let number = (1 << width) - 1 + self.number(width);
        self.lose_if(number >= end);
        number.min(end - 1)
    }

    /// A small number that may be under zero, nearer to it than `end`.
    pub(crate) fn signed(&mut self, end: i32) -> i32 {
        let code = self.small(2 * end as u32 - 1);
        let size = code.div_ceil(2) as i32;
        if code.is_multiple_of(2) { -size } else { size }
    }

    pub(crate) fn skip(&mut self, count: usize) {
        self.at += count;
    }

    /// Passes over `count` small numbers.
    pub(crate) fn skip_small(&mut self, count: u32) {
        for _ in 0..count {
            self.small(u32::MAX);
        }
    }
}

/// Writes bits, as [`Bits`] reads them.
#[derive(Default)]
pub(crate) struct Written {
    bytes: Vec<u8>,
    left: u32,
}

impl Written {
    pub(crate) fn bit(&mut self, is_set: bool) {
        if self.left == 0 {
            self.bytes.push(0);
            self.left = u8::BITS;
        }
        self.left -= 1;
        let last = self.bytes.len() - 1;
        self.bytes[last] |= u8::from(is_set) << self.left;
    }

    pub(crate) fn number(&mut self, number: u32, width: u32) {
        (0..width)
            .rev()
            .for_each(|bit| self.bit(number >> bit & 1 == 1));
    }

    pub(crate) fn small(&mut self, number: u32) {
        let width = (number + 1).ilog2();
        self.number(0, width);
        self.number(number + 1, width + 1);
    }

    pub(crate) fn signed(&mut self, number: i32) {
        let twice = 2 * number.unsigned_abs();
        self.small(if number > 0 { twice - 1 } else { twice });
    }

    /// Copies the bits of `from` between two places.
    pub(crate) fn copy(&mut self, from: &Bits, (begins, ends): (usize, usize)) {
        let mut from = Bits {
            at: begins,
            ..*from
        };
        (begins..ends).for_each(|_| self.bit(from.is_set()));
    }

    /// Ends what is written with a set bit, and fills its last byte up.
    pub(crate) fn end(mut self) -> Vec<u8> {
        self.bit(true);
        self.bytes
    }

    /// Fills the last byte up with set bits.
    pub(crate) fn filled(mut self) -> Vec<u8> {
        while self.left > 0 {
            self.bit(true);
        }
        self.bytes
    }
}

/// The place of the last bit that is set, which ends what is said.
pub(crate) fn last_set(plain: &[u8]) -> Option<usize> {
    let zeros = plain.iter().rev().map(|byte| byte.trailing_zeros());
    let mut after = 0;
    let is_last = zeros.inspect(|zeros| after += zeros).any(|zeros| zeros < 8);
    is_last.then(|| 8 * plain.len() - after as usize - 1)
}

/// How many bits tell one of `count` things apart.
pub(crate) fn width(count: usize) -> u32 {
    count.next_power_of_two().ilog2()
}

#[cfg(test)]
mod tests {
    use super::*;

    const ANY: u32 = u32::MAX;

    #[test]
    fn numbers_are_read_as_they_were_written() {
        let mut written = Written::default();
        written.number(0x1_2345, 17);
        [0, 1, 7, 70_000]
            .into_iter()
            .for_each(|number| written.small(number));
        [0, 3, -3, -900]
            .into_iter()
            .for_each(|number| written.signed(number));
        written.number(u32::MAX, 32);
        let bytes = written.end();

        let mut bits = Bits::of(&bytes);

        assert_eq!(bits.number(17), 0x1_2345);
        assert_eq!([(); 4].map(|()| bits.small(ANY)), [0, 1, 7, 70_000]);
        assert_eq!([(); 4].map(|()| bits.signed(901)), [0, 3, -3, -900]);
        assert_eq!(bits.number(32), u32::MAX);
        assert_eq!(
            (bits.is_set(), bits.number(0), bits.is_lost()),
            (true, 0, false)
        );
    }

    #[test]
    fn there_is_nothing_but_zeros_past_the_end() {
        let mut bits = Bits::of(&[0xFF]);
        bits.skip(8);

        assert!(!bits.is_lost());
        assert_eq!(bits.number(9), 0);
        assert!(bits.is_lost());
        bits.skip_small(1);
        assert_eq!(bits.at(), 8 + 9 + 31 + 31);
    }

    #[test]
    fn a_number_no_film_holds_loses_the_reader() {
        let mut written = Written::default();
        [4, 5].into_iter().for_each(|number| written.small(number));
        let bytes = written.end();
        let mut bits = Bits::of(&bytes);

        let read = [
            (bits.small(5), bits.is_lost()),
            (bits.small(5), bits.is_lost()),
        ];

        assert_eq!(read, [(4, false), (4, true)]);
    }

    #[test]
    fn a_copy_goes_on_from_wherever_the_last_bit_was() {
        let bytes = [0b1011_0010, 0b0111_0001];
        let mut written = Written::default();
        written.number(0b10, 2);

        written.copy(&Bits::of(&bytes), (2, 12));

        assert_eq!(written.end(), [0b1011_0010, 0b0111_1000]);
    }
}
