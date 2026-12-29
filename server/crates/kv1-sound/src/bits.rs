/// Numbers of any width out of a run of bytes. What lies past their end reads
/// as zeros.
#[derive(Clone)]
pub(crate) struct Bits<'a> {
    bytes: &'a [u8],
    at: usize,
}

impl<'a> Bits<'a> {
    /// The bits of `bytes` from the one at `at` on.
    pub(crate) fn at(bytes: &'a [u8], at: usize) -> Self {
        Self { bytes, at }
    }

    /// How many bits were passed.
    pub(crate) fn passed(&self) -> usize {
        self.at
    }

    /// The next `count` bits, at most 32.
    #[inline(always)]
    pub(crate) fn take(&mut self, count: usize) -> u32 {
        let next = self.peek(count);
        self.at += count;
        next
    }

    /// The same without passing them.
    #[inline(always)]
    pub(crate) fn peek(&self, count: usize) -> u32 {
        (self.ahead() >> 1 >> (63 - count)) as u32
    }

    // At least the next 57 bits, from the highest one down.
    #[inline(always)]
    fn ahead(&self) -> u64 {
        let first = self.at / 8;
        let word = match self.bytes.get(first..).and_then(|rest| rest.first_chunk()) {
            Some(eight) => u64::from_be_bytes(*eight),
            None => self.last(first),
        };
        word << (self.at % 8)
    }

    /// The zeros up to the next one, as the high part of a number whose `low` bits
    /// follow that one.
    #[inline(always)]
    pub(crate) fn rice(&mut self, low: usize) -> u32 {
        const HELD: usize = 57;
        let ahead = self.ahead();
        let zeros = ahead.leading_zeros() as usize;
        if zeros + 1 + low > HELD {
            return (self.zeros() as u32) << low | self.take(low);
        }
        self.at += zeros + 1 + low;
        (zeros as u32) << low | (ahead << zeros << 1 >> 1 >> (63 - low)) as u32
    }

    /// The next `count` bits as a number that may be under zero.
    #[inline(always)]
    pub(crate) fn signed(&mut self, count: usize) -> i32 {
        let unused = 32 - count;
        (self.take(count) << unused) as i32 >> unused
    }

    #[inline(always)]
    pub(crate) fn flag(&mut self) -> bool {
        self.take(1) == 1
    }

    /// Passes the zeros up to the next one, and that one. Says how many there were.
    #[inline(always)]
    pub(crate) fn zeros(&mut self) -> usize {
        const TOGETHER: usize = 32;
        let from = self.at;
        while self.at < 8 * self.bytes.len() {
            let next = self.peek(TOGETHER);
            if next != 0 {
                let zeros = self.at - from + next.leading_zeros() as usize;
                self.at = from + zeros + 1;
                return zeros;
            }
            self.at += TOGETHER;
        }
        self.at - from
    }

    pub(crate) fn skip(&mut self, count: usize) {
        self.at += count;
    }

    /// Skips `count` bits where a flag says they are there.
    pub(crate) fn skip_told(&mut self, count: usize) {
        if self.flag() {
            self.skip(count);
        }
    }

    #[cold]
    fn last(&self, first: usize) -> u64 {
        let bytes = (first..first + 8).map(|at| self.bytes.get(at).copied().unwrap_or(0));
        bytes.fold(0, |word, byte| word << 8 | u64::from(byte))
    }
}

#[cfg(test)]
pub(crate) mod testing;
#[cfg(test)]
mod tests;
