use super::params::MayChange;
use crate::bits::Bits;

/// A channel is foretold from its last samples, and from how far off the last ones
/// were foretold.
const SOUND: usize = 8;
const ERRORS: usize = 4;
/// The most samples a block has.
pub(super) const LONGEST: usize = 160;

/// How the samples of a channel are coded.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Coding {
    book: u32,
    /// How many bits a sample has beside what the book says of it.
    low: u32,
    offset: i32,
    from_sound: Foretold<SOUND>,
    from_errors: Foretold<ERRORS>,
    /// How far down what is foretold is brought.
    shift: u32,
    errors: Option<[i32; ERRORS]>,
}

/// How much of each sample before is in the next one, the latest last.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
struct Foretold<const N: usize> {
    order: usize,
    much: [i32; N],
}

/// How to read a sample of a channel.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(super) struct Reading {
    book: u32,
    low: u32,
    least: i32,
    unused: u32,
}

/// The last samples of a channel, and how far off they were foretold.
#[derive(Clone, Copy, Debug, Default)]
pub(super) struct Channel {
    sound: [i32; SOUND],
    errors: [i32; ERRORS],
}

impl Coding {
    /// Samples written as they are.
    pub(super) const PLAIN: Self = Self {
        book: 0,
        low: 24,
        offset: 0,
        from_sound: Foretold::NOTHING,
        from_errors: Foretold::NOTHING,
        shift: 0,
        errors: None,
    };

    pub(super) fn change(&mut self, bits: &mut Bits<'_>, may_change: MayChange) -> Option<()> {
        if may_change.is_told(MayChange::FROM_SOUND, bits) {
            self.from_sound = Foretold::read(bits, &mut self.shift)?;
            let has_samples = self.from_sound.order > 0 && bits.flag();
            (!has_samples).then_some(())?;
        }
        if may_change.is_told(MayChange::FROM_ERRORS, bits) {
            self.from_errors = Foretold::read(bits, &mut self.shift)?;
            let order = self.from_errors.order;
            let has_samples = order > 0 && bits.flag();
            self.errors = has_samples.then(|| errors(bits, order)).or(self.errors);
        }
        if may_change.is_told(MayChange::OFFSET, bits) {
            self.offset = bits.signed(15);
        }
        (self.book, self.low) = (bits.take(2), bits.take(5));
        Some(())
    }

    /// How samples whose lowest `unused` bits are left out are read.
    pub(super) fn reading(&self, unused: u32) -> Option<Reading> {
        const DEEPEST: u32 = 24;
        let low = self.low.checked_sub(unused).filter(|low| *low <= DEEPEST)?;
        let below = match self.book {
            0 => 1 << low >> 1,
            book => (7 << low) + (1 << (low + 2) >> book),
        };
        Some(Reading {
            book: self.book,
            low,
            least: self.offset - below,
            unused,
        })
    }
}

impl<const N: usize> Foretold<N> {
    const NOTHING: Self = Self {
        order: 0,
        much: [0; N],
    };

    fn read(bits: &mut Bits<'_>, shift: &mut u32) -> Option<Self> {
        const WIDEST: usize = 16;
        let order = bits.take(4) as usize;
        if order == 0 {
            return Some(Self::NOTHING);
        }
        *shift = bits.take(4);
        let (width, up) = (bits.take(5) as usize, bits.take(3) as usize);
        if order > N || width == 0 || width + up > WIDEST {
            return None;
        }
        let mut much = [0; N];
        let latest_first = much.iter_mut().rev().take(order);
        latest_first.for_each(|much| *much = bits.signed(width) << up);
        Some(Self { order, much })
    }

    // What the `N` samples from the one at `at` on say of the next.
    #[inline(always)]
    fn at(&self, all: &[i32], at: usize) -> i64 {
        match all[at..].first_chunk::<N>() {
            Some(before) if self.order > 0 => (0..N)
                .map(|at| i64::from(self.much[at]) * i64::from(before[at]))
                .sum(),
            _ => 0,
        }
    }
}

fn errors(bits: &mut Bits<'_>, order: usize) -> [i32; ERRORS] {
    let (width, up) = (bits.take(4) as usize, bits.take(4));
    let mut errors = [0; ERRORS];
    if width > 0 {
        let latest_first = errors.iter_mut().rev().take(order);
        latest_first.for_each(|error| *error = bits.signed(width) << up);
    }
    errors
}

impl Reading {
    /// The next sample, or `None` for what is in no book.
    #[inline(always)]
    pub(super) fn sample(&self, bits: &mut Bits<'_>) -> Option<i32> {
        let high = if self.book == 0 { 0 } else { self.high(bits)? };
        let sample = (high << self.low | bits.take(self.low as usize)) as i32 + self.least;
        Some(sample << self.unused)
    }

    // The likeliest numbers are the ones in the middle, and take the fewest bits.
    #[inline(always)]
    fn high(&self, bits: &mut Bits<'_>) -> Option<u32> {
        const MIDDLE: u32 = 7;
        const FURTHEST: u32 = 6;
        let width = 3 - self.book;
        if bits.flag() {
            return Some(MIDDLE + bits.take(width as usize));
        }
        let is_above = bits.flag();
        let away = bits.zeros() as u32;
        if away > FURTHEST {
            return None;
        }
        Some(if is_above {
            MIDDLE + (1 << width) + away
        } else {
            MIDDLE - 1 - away
        })
    }
}

impl Channel {
    /// Adds what is foretold to each of `samples`, and leaves out their lowest
    /// `unused` bits.
    pub(super) fn add_foretold(&mut self, coding: &mut Coding, unused: u32, samples: &mut [i32]) {
        let mut sound = [0; SOUND + LONGEST];
        let mut errors = [0; ERRORS + LONGEST];
        sound[..SOUND].copy_from_slice(&self.sound);
        errors[..ERRORS].copy_from_slice(&coding.errors.take().unwrap_or(self.errors));
        for (at, sample) in samples.iter_mut().enumerate() {
            let sums = coding.from_sound.at(&sound, at) + coding.from_errors.at(&errors, at);
            let foretold = (sums >> coding.shift) as i32;
            *sample = foretold.wrapping_add(*sample) & -1 << unused;
            sound[SOUND + at] = *sample;
            errors[ERRORS + at] = sample.wrapping_sub(foretold);
        }
        self.sound = last(&sound, samples.len());
        self.errors = last(&errors, samples.len());
    }
}

// The `N` before the one that would be next, after `lasting` samples.
fn last<const N: usize>(all: &[i32], lasting: usize) -> [i32; N] {
    all[lasting..].first_chunk().copied().unwrap_or([0; N])
}

#[cfg(test)]
mod tests;
