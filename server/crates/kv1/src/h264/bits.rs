use crate::bytes::number;

/// What a unit says once the bytes that keep it from looking like the start of
/// another are taken out.
pub(super) fn plain(unit: &[u8]) -> Vec<u8> {
    let mut plain = Vec::with_capacity(unit.len());
    let mut zeros = 0;
    for byte in unit {
        if zeros >= 2 && *byte == 3 {
            zeros = 0;
            continue;
        }
        zeros = if *byte == 0 { zeros + 1 } else { 0 };
        plain.push(*byte);
    }
    plain
}

/// The unit that says `plain`.
pub(super) fn kept_apart(plain: &[u8]) -> Vec<u8> {
    let mut unit = Vec::with_capacity(plain.len() + plain.len() / 64);
    let mut zeros = 0;
    for byte in plain {
        if zeros >= 2 && *byte <= 3 {
            unit.push(3);
            zeros = 0;
        }
        zeros = if *byte == 0 { zeros + 1 } else { 0 };
        unit.push(*byte);
    }
    unit
}

/// Reads bits, from the highest of each byte on. One that finds something no film
/// says, or nothing more, is lost: it reads zeros, and what was read means nothing.
#[derive(Clone, Default)]
pub(super) struct Bits<'a> {
    bytes: &'a [u8],
    pub(super) at: usize,
    pub(super) is_lost: bool,
}

impl<'a> Bits<'a> {
    pub(super) fn of(bytes: &'a [u8]) -> Self {
        Self {
            bytes,
            ..Self::default()
        }
    }

    pub(super) fn lose(&mut self) {
        self.is_lost = true;
    }

    /// The next `width` bits, 32 at most.
    pub(super) fn number(&mut self, width: usize) -> u32 {
        let first = self.at / 8;
        let past = (self.at + width).div_ceil(8);
        let Some(bytes) = self.bytes.get(first..past) else {
            self.lose();
            return 0;
        };
        let after = past * 8 - self.at - width;
        self.at += width;
        (number(bytes) >> after & ((1 << width) - 1)) as u32
    }

    pub(super) fn next_whole_byte(&mut self) {
        self.at = self.at.next_multiple_of(8);
    }

    pub(super) fn yes(&mut self) -> bool {
        self.number(1) == 1
    }

    /// A number written in as few bits as it is small.
    pub(super) fn small(&mut self) -> u32 {
        const WIDEST: usize = 31;
        let Some(width) = (0..=WIDEST).find(|_| self.yes()) else {
            self.lose();
            return 0;
        };
        (1 << width) - 1 + self.number(width)
    }

    /// Passes over `count` of them.
    pub(super) fn pass(&mut self, count: usize) {
        for _ in 0..count {
            self.small();
        }
    }

    /// A small number that may be under zero.
    pub(super) fn signed(&mut self) -> i32 {
        let code = self.small();
        let size = code.div_ceil(2) as i32;
        if code % 2 == 0 { -size } else { size }
    }
}

#[derive(Default)]
pub(super) struct Written {
    bytes: Vec<u8>,
    held: u64,
    width: usize,
}

impl Written {
    /// How many bits there are.
    pub(super) fn len(&self) -> usize {
        self.bytes.len() * 8 + self.width
    }

    pub(super) fn number(&mut self, number: u32, width: usize) {
        self.held = self.held << width | u64::from(number);
        self.width += width;
        while self.width >= 8 {
            self.width -= 8;
            self.bytes.push((self.held >> self.width) as u8);
        }
    }

    /// Writes what `bits` goes on with, up to its bit `until`, which it has.
    pub(super) fn copy(&mut self, bits: &Bits, until: usize) {
        const AT_ONCE: usize = 32;
        let mut bits = bits.clone();
        for from in (bits.at..until).step_by(AT_ONCE) {
            let width = AT_ONCE.min(until - from);
            self.number(bits.number(width), width);
        }
    }

    /// Goes on to the next whole byte with `filling` bits.
    pub(super) fn fill(&mut self, filling: u32) {
        while self.width > 0 {
            self.number(filling, 1);
        }
    }

    pub(super) fn bytes(mut self) -> Vec<u8> {
        self.fill(0);
        self.bytes
    }
}

#[cfg(test)]
mod tests;
