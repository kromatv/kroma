const TOP: u32 = 1 << 31;
const BOTTOM: u32 = TOP >> 8;

/// The packed numbers of a frame, read from both of its ends: from the front
/// what is worth a part of a bit, from the back whole bits.
#[derive(Clone)]
pub(super) struct Packed<'a> {
    bytes: &'a [u8],
    front: usize,
    back: usize,
    last: u32,
    value: u32,
    range: u32,
    window: u64,
    held: u32,
    taken: i32,
}

impl<'a> Packed<'a> {
    pub(super) fn new(bytes: &'a [u8]) -> Self {
        let first = u32::from(bytes.first().copied().unwrap_or(0));
        let mut packed = Self {
            bytes,
            front: 1,
            back: 0,
            last: first,
            value: 127 - (first >> 1),
            range: 128,
            window: 0,
            held: 0,
            taken: 9,
        };
        packed.fill();
        packed
    }

    /// How many bits there are in all.
    pub(super) fn bits(&self) -> i32 {
        8 * self.bytes.len() as i32
    }

    /// How many bits were read, a part of one counted as whole.
    pub(super) fn told(&self) -> i32 {
        self.taken - (32 - self.range.leading_zeros() as i32)
    }

    /// How many eighths of a bit were read.
    pub(super) fn told_eighths(&self) -> i32 {
        let mut log = 32 - self.range.leading_zeros() as i32;
        let mut rest = self.range >> (log - 16);
        for _ in 0..3 {
            rest = (rest * rest) >> 15;
            log = log << 1 | (rest >> 16) as i32;
            let has_grown = rest >> 16;
            rest >>= has_grown;
        }
        8 * self.taken - log
    }

    /// What both ends of the encoder were at after the same numbers.
    pub(super) fn state(&self) -> u32 {
        self.range
    }

    /// Reads no more than the first `bytes` from here on.
    pub(super) fn ends_after(&mut self, bytes: usize) {
        self.bytes = &self.bytes[..bytes.min(self.bytes.len())];
    }

    /// Everything counts as read.
    pub(super) fn skip(&mut self) {
        self.taken += self.bits() - self.told();
    }

    /// A bit that is set once in two to the power of `rarity`.
    #[inline]
    pub(super) fn bit(&mut self, rarity: u32) -> bool {
        let part = self.range >> rarity;
        let is_set = self.value < part;
        if is_set {
            self.range = part;
        } else {
            self.value -= part;
            self.range -= part;
        }
        self.fill();
        is_set
    }

    /// One of the numbers of `table`, which says how much of two to the power of
    /// `bits` is above each.
    #[inline]
    pub(super) fn one_of(&mut self, table: &[u8], bits: u32) -> usize {
        let part = self.range >> bits;
        let mut above = self.range;
        for (at, left) in table.iter().enumerate() {
            let below = part * u32::from(*left);
            if self.value >= below {
                self.value -= below;
                self.range = above - below;
                self.fill();
                return at;
            }
            above = below;
        }
        0
    }

    /// Where the next number is among `total`, for `settle` to say which it was.
    #[inline]
    pub(super) fn place(&self, total: u32) -> u32 {
        total - (self.value / (self.range / total) + 1).min(total)
    }

    #[inline]
    pub(super) fn settle(&mut self, from: u32, to: u32, total: u32) {
        let part = self.range / total;
        let above = part * (total - to);
        self.value = self.value.wrapping_sub(above);
        self.range = if from > 0 {
            part * (to - from)
        } else {
            self.range - above
        };
        self.fill();
    }

    /// A number below `count`, each as likely.
    #[inline]
    pub(super) fn below(&mut self, count: u32) -> u32 {
        let last = count - 1;
        let low = (32 - last.leading_zeros()).saturating_sub(8);
        let total = (last >> low) + 1;
        let high = self.place(total);
        self.settle(high, high + 1, total);
        (high << low | self.raw(low)).min(last)
    }

    /// The next `count` whole bits, 25 at most.
    #[inline]
    pub(super) fn raw(&mut self, count: u32) -> u32 {
        while self.held < count {
            self.back += 1;
            let at = self.bytes.len().checked_sub(self.back);
            let byte = at.map_or(0, |at| self.bytes[at]);
            self.window |= u64::from(byte) << self.held;
            self.held += 8;
        }
        let bits = self.window as u32 & ((1 << count) - 1);
        self.window >>= count;
        self.held -= count;
        self.taken += count as i32;
        bits
    }

    #[inline]
    fn fill(&mut self) {
        while self.range <= BOTTOM {
            let next = u32::from(self.bytes.get(self.front).copied().unwrap_or(0));
            let byte = (self.last << 8 | next) >> 1;
            self.front += 1;
            self.last = next;
            self.taken += 8;
            self.range <<= 8;
            self.value = ((self.value << 8) + (!byte & 0xFF)) & (TOP - 1);
        }
    }
}

#[cfg(test)]
mod tests;
