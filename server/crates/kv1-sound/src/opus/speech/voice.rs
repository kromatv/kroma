use std::ops::Range;

use super::filter::{Filter, filter};
use super::fixed::{inverse, part, power, quotient, rounded, sample};
use super::frame::{Beside, Echo, Frame, Kind, Telling};
use super::outline::{self, Outline};
use super::pulses;
use super::tables::WEAKER_BY;
use crate::opus::range::Packed;

/// The most samples a frame has, which is also how far back an echo goes.
const LONGEST: usize = 320;
const ONE: i32 = 1 << 16;
/// How loud the first frame is told to be beside.
const USUAL: i32 = 10;

/// The sound of one channel of speech, up to the last frame.
pub(super) struct Voice {
    rate: usize,
    /// The samples of the last 20 ms, then those of the frame.
    samples: [i32; 2 * LONGEST],
    /// The last ones before their loudness, for the filter.
    recent: [i32; 16],
    outline: Outline,
    loudness: i32,
    gain: i32,
    is_first: bool,
    period: Option<i32>,
}

/// What a frame is made with, for each of its parts.
struct Making {
    kind: Kind,
    filters: [Filter; 2],
    /// Whether the two filters are not the same.
    changes: bool,
    gains: [i32; 4],
    periods: [usize; 4],
    echoes: [[i32; 5]; 4],
    weaker: i32,
}

/// The sound of a frame before its filter and its loudness.
struct Source {
    pulses: [i32; LONGEST],
    /// What an echo is made of, the samples of 20 ms before a frame first.
    echoed: [i32; 2 * LONGEST],
}

impl Voice {
    pub(super) fn new() -> Self {
        Self {
            rate: 0,
            samples: [0; 2 * LONGEST],
            recent: [0; 16],
            outline: [0; 16],
            loudness: USUAL,
            gain: ONE,
            is_first: true,
            period: None,
        }
    }

    /// Goes over to another rate, with nothing heard before.
    pub(super) fn goes_at(&mut self, rate: usize) {
        if self.rate != rate {
            self.rate = rate;
            self.forget();
        }
    }

    /// Forgets the sound that was before where there was none in the last frame.
    pub(super) fn go_on(&mut self, had_sound: bool) {
        if !had_sound {
            self.forget();
        }
    }

    /// Forgets the sound that was before.
    pub(super) fn forget(&mut self) {
        self.samples = [0; 2 * LONGEST];
        self.recent = [0; 16];
        self.loudness = USUAL;
        self.is_first = true;
    }

    /// Goes on after a frame that is lost.
    pub(super) fn lose(&mut self) {
        self.loudness = USUAL;
    }

    /// Reads a frame that is only a copy of one before.
    pub(super) fn skip(&mut self, packed: &mut Packed, telling: &Telling) {
        self.read_frame(packed, telling);
    }

    fn read_frame(&mut self, packed: &mut Packed, telling: &Telling) -> (Frame, [i32; LONGEST]) {
        let frame = Frame::read(packed, telling, &mut self.period);
        let mut pulses = [0; LONGEST];
        let lasting = 5 * telling.parts * telling.rate;
        pulses::read(
            packed,
            frame.kind,
            &mut pulses[..lasting.next_multiple_of(16)],
        );
        (frame, pulses)
    }

    /// Reads a frame, and gives its samples.
    pub(super) fn read(&mut self, packed: &mut Packed, telling: &Telling) -> &[i32] {
        let (frame, pulses) = self.read_frame(packed, telling);
        let making = self.making(&frame, telling);
        let mut source = Source {
            pulses: raised(&pulses, &frame),
            echoed: [0; 2 * LONGEST],
        };
        for part in 0..telling.parts {
            self.make(part, &making, &mut source);
        }
        self.is_first = false;
        let lasting = 5 * telling.parts * self.rate;
        let before = 20 * self.rate;
        self.samples.copy_within(lasting..lasting + before, 0);
        &self.samples[before - lasting..before]
    }

    fn making(&mut self, frame: &Frame, telling: &Telling) -> Making {
        let mut gains = [0; 4];
        for (part, gain) in gains.iter_mut().enumerate().take(telling.parts) {
            let is_alone = part == 0 && telling.beside != Beside::Last;
            *gain = self.louder(frame.louder[part], is_alone);
        }
        let book = telling.book();
        let count = book.apart.len() - 1;
        let outline = outline::read(book, frame.outline, &frame.changes);
        let last = filter(&outline, count);
        let changes = !self.is_first && frame.between < 4;
        let first = match changes {
            true => {
                let between = outline::between(&self.outline, &outline, frame.between);
                filter(&between, count)
            }
            false => last,
        };
        self.outline = outline;
        let echo = frame.echo.as_ref();
        Making {
            kind: frame.kind,
            filters: [first, last],
            changes,
            gains,
            periods: echo.map_or([0; 4], |echo| echo.periods(telling)),
            echoes: echo.map_or([[0; 5]; 4], Echo::shares),
            weaker: echo.map_or(0, |echo| WEAKER_BY[echo.weaker]),
        }
    }

    // How loud a part is, as told on its own or beside the one before.
    fn louder(&mut self, told: i32, is_alone: bool) -> i32 {
        const STEP: i32 = (ONE * ((88 - 2) * 128 / 6)) / 63;
        const LEAST: i32 = 2 * 128 / 6 + 16 * 128;
        let step = told - 4;
        let far = 2 * 36 - 64 + self.loudness;
        self.loudness = match is_alone {
            true => told.max(self.loudness - 16),
            false if step > far => self.loudness + 2 * step - far,
            false => self.loudness + step,
        }
        .clamp(0, 63);
        power((part(STEP, self.loudness) + LEAST).min(3967))
    }

    fn make(&mut self, part: usize, making: &Making, source: &mut Source) {
        let lasting = 5 * self.rate;
        let from = part * lasting;
        let gain = making.gains[part];
        let louder = self.go_to(gain);
        if making.kind.has_voice() {
            self.prepare_echo(part, (making, louder), source);
            let period = making.periods[part];
            let place = (20 * self.rate + from, from, lasting);
            source.echo(place, period, making.echoes[part]);
        }
        let count = if self.rate == 16 { 16 } else { 10 };
        let filter = &making.filters[part / 2][..count];
        let mut held = [0; 16 + 80];
        held[..16].copy_from_slice(&self.recent);
        let samples = &mut self.samples[20 * self.rate + from..][..lasting];
        let pulses = &source.pulses[from..][..lasting];
        for (at, (made, pulse)) in samples.iter_mut().zip(pulses).enumerate() {
            let before = held[16 + at - count..16 + at].iter().rev();
            let taken = before.zip(filter).map(|(held, by)| self::part(*held, *by));
            let taken = taken.fold(count as i32 / 2, i32::wrapping_add);
            let new = pulse.wrapping_add(taken << 4);
            held[16 + at] = new;
            *made = sample(rounded(self::part(new, gain >> 6), 8));
        }
        self.recent.copy_from_slice(&held[lasting..lasting + 16]);
    }

    // Takes over the gain of a part, and says how much louder that makes what was
    // before.
    fn go_to(&mut self, gain: i32) -> i32 {
        if gain == self.gain {
            return ONE;
        }
        let louder = quotient(self.gain, gain, 16);
        self.recent = self.recent.map(|before| part(louder, before));
        self.gain = gain;
        louder
    }

    // What the echo of a part is made of: the samples of before, with the filter
    // of this part taken off, or what was made since.
    fn prepare_echo(&self, part: usize, (making, louder): (&Making, i32), source: &mut Source) {
        let start = 20 * self.rate + part * 5 * self.rate;
        let before = start - making.periods[part] - 2..start;
        if part == 0 || part == 2 && making.changes {
            self.unfilter(part, making, (before, source));
        } else if louder != ONE {
            for echoed in &mut source.echoed[before] {
                *echoed = self::part(louder, *echoed);
            }
        }
    }

    fn unfilter(
        &self,
        part: usize,
        making: &Making,
        (before, source): (Range<usize>, &mut Source),
    ) {
        let mut quieter = inverse(making.gains[part], 47);
        if part == 0 {
            quieter = self::part(quieter, making.weaker) << 2;
        }
        let count = if self.rate == 16 { 16 } else { 10 };
        let filter = &making.filters[part / 2][..count];
        for at in before {
            let before = self.samples[at - count..at].iter().rev();
            let taken = before
                .zip(filter)
                .fold(0, |sum: i32, (sample, by)| sum.wrapping_add(sample * by));
            let rest = (self.samples[at] << 12).wrapping_sub(taken);
            source.echoed[at] = self::part(quieter, sample(rounded(rest, 12)));
        }
    }
}

impl Source {
    // Puts on the pulses what was a period before them.
    fn echo(
        &mut self,
        (start, from, lasting): (usize, usize, usize),
        period: usize,
        echo: [i32; 5],
    ) {
        for at in 0..lasting {
            let around = &self.echoed[start + at - period - 2..][..5];
            let taken = around.iter().rev().zip(echo);
            let taken = taken.map(|(echoed, by)| part(*echoed, by));
            let taken = taken.fold(2, i32::wrapping_add);
            let pulse = &mut self.pulses[from + at];
            *pulse = pulse.wrapping_add(taken << 1);
            self.echoed[start + at] = *pulse << 1;
        }
    }
}

// The pulses with their noise: none is quite as told, and half are turned.
fn raised(pulses: &[i32; LONGEST], frame: &Frame) -> [i32; LONGEST] {
    const LESS: i32 = 80 << 4;
    const RAISED: [i32; 6] = [100, 240, 100, 240, 32, 100];
    let more = RAISED[frame.kind.place()] << 4;
    let mut seed = frame.seed;
    pulses.map(|pulse| {
        seed = seed.wrapping_mul(196_314_165).wrapping_add(907_633_515);
        let raised = (pulse << 14) - pulse.signum() * LESS + more;
        let raised = if seed < 0 { -raised } else { raised };
        seed = seed.wrapping_add(pulse);
        raised
    })
}

#[cfg(test)]
mod tests;
