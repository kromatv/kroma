use super::bands::{Bands, Part};
use super::bass::Bass;
use super::coding::{Channel, Coding, DEEPEST, Held};
use super::frame::Frame;
use super::tables::{FINE_STEPS, STEPS};
use super::{BANDS, CHANNELS, vectors};
use crate::bits::Bits;

pub(super) const EIGHT: usize = 8;
/// How many samples a band has in the longest part of a frame.
pub(super) const LONGEST: usize = 4 * EIGHT;
/// How many samples before each one it can be foretold from.
const BEFORE: usize = 4;
const MARK: u32 = 0xFFFF;

/// The samples of a band after channels were added up.
pub(super) type Mixed = [f32; LONGEST];

type Steps = [u32; DEEPEST + 1];

/// The samples of the bands of all channels, those of a band one after the other
/// and after the last few of the part before.
pub(super) struct Samples {
    channels: [Channels; CHANNELS],
    /// How many each band has.
    count: usize,
    pub(super) bass: Bass,
}

type Channels = [[f32; BEFORE + LONGEST]; BANDS];

impl Samples {
    pub(super) fn new() -> Self {
        Self {
            channels: [[[0.0; BEFORE + LONGEST]; BANDS]; CHANNELS],
            count: 0,
            bass: Bass::new(),
        }
    }

    /// `None` where the bits are not what a coder writes.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        (frame, coding): (&Frame, &Coding),
        part: &Part,
    ) -> Option<()> {
        self.move_on(part.eights * EIGHT);
        self.read_shapes(bits, coding, part);
        self.bass.read(bits, (frame.bass, part.eights))?;
        let steps = if frame.is_lossless {
            &FINE_STEPS
        } else {
            &STEPS
        };
        for eight in 0..part.eights {
            for (at, channel) in coding.channels.iter().enumerate() {
                let bands = (&part.channels[at], &mut self.channels[at]);
                read_eights(bits, (channel, steps, eight), bands)?;
            }
            let is_last = eight + 1 == part.eights;
            if (is_last || frame.is_marked) && bits.take(16) != MARK {
                return None;
            }
        }
        self.foretell(coding, part);
        self.share(coding, part);
        Some(())
    }

    /// Adds a band of a channel to `mixed`, as loud as `gain` says.
    #[inline(always)]
    pub(super) fn add(&self, (channel, band): (usize, usize), gain: f32, mixed: &mut Mixed) {
        let samples = &self.channels[channel][band][BEFORE..];
        for (mixed, sample) in mixed.iter_mut().zip(samples) {
            *mixed += sample * gain;
        }
    }

    /// Forgets what came before.
    pub(super) fn forget(&mut self) {
        *self = Self::new();
    }

    fn move_on(&mut self, count: usize) {
        for band in self.channels.iter_mut().flatten() {
            band.copy_within(self.count..self.count + BEFORE, 0);
            band[BEFORE..].fill(0.0);
        }
        self.count = count;
    }

    fn read_shapes(&mut self, bits: &mut Bits<'_>, coding: &Coding, part: &Part) {
        for (at, channel) in coding.channels.iter().enumerate() {
            for band in channel.sampled..channel.bands {
                let shape = vectors::shape(bits.take(10) as usize);
                let [loudness, _] = part.channels[at].loudness[band];
                let samples = self.channels[at][band][BEFORE..][..self.count].iter_mut();
                samples
                    .zip(shape)
                    .for_each(|(sample, shape)| *sample = shape * loudness);
            }
        }
    }

    fn foretell(&mut self, coding: &Coding, part: &Part) {
        for (at, channel) in coding.channels.iter().enumerate() {
            for band in 0..channel.bands {
                let Some(prediction) = part.channels[at].prediction(band) else {
                    continue;
                };
                let samples = &mut self.channels[at][band];
                for now in BEFORE..BEFORE + self.count {
                    let before = prediction.iter().enumerate();
                    samples[now] += before
                        .map(|(back, much)| much * samples[now - 1 - back])
                        .sum::<f32>();
                }
            }
        }
    }

    fn share(&mut self, coding: &Coding, part: &Part) {
        for (at, channel) in coding.channels.iter().enumerate() {
            let Some(source) = channel.source else {
                continue;
            };
            for band in channel.bands..coding.channels[source].bands {
                let share = part.channels[at].shares[band];
                self.channels[at][band] = self.channels[source][band].map(|sample| sample * share);
            }
        }
    }
}

// Eight samples of each band of a channel that is held sample by sample.
#[inline(always)]
fn read_eights(
    bits: &mut Bits<'_>,
    (channel, steps, eight): (&Channel, &Steps, usize),
    (bands, samples): (&Bands, &mut Channels),
) -> Option<()> {
    const STEP: f32 = 1.0 / (1 << 22) as f32;
    for band in 0..channel.sampled {
        let depth = bands.depths[band];
        if depth == 0 {
            continue;
        }
        let (held, worth) = channel.samples[depth];
        let [first, second] = bands.loudness[band];
        let has_changed = (1..=eight).contains(&bands.changes[band]);
        let loudness = if has_changed { second } else { first };
        let one = steps[depth] as f32 * STEP * worth * loudness;
        let read = read_eight(bits, depth, held)?;
        if band >= channel.bands {
            continue;
        }
        let place = &mut samples[band][BEFORE + eight * EIGHT..][..EIGHT];
        for (sample, read) in place.iter_mut().zip(read) {
            *sample = read as f32 * one;
        }
    }
    Some(())
}

#[inline(always)]
fn read_eight(bits: &mut Bits<'_>, depth: usize, held: Held) -> Option<[i32; EIGHT]> {
    match held {
        Held::Coded(book) => Some(std::array::from_fn(|_| book.read(bits))),
        Held::Plain => Some(std::array::from_fn(|_| bits.signed(depth - 3))),
        Held::Together => read_together(bits, depth),
    }
}

fn read_together(bits: &mut Bits<'_>, depth: usize) -> Option<[i32; EIGHT]> {
    match depth {
        1 => fours::<3>(bits),
        2 => fours::<5>(bits),
        3 => fours::<7>(bits),
        4 => fours::<9>(bits),
        5 => fours::<13>(bits),
        6 => fours::<17>(bits),
        _ => fours::<25>(bits),
    }
}

#[inline(always)]
fn fours<const STEPS: u32>(bits: &mut Bits<'_>) -> Option<[i32; EIGHT]> {
    let [first, second] = [four::<STEPS>(bits)?, four::<STEPS>(bits)?];
    let mut all = [0; EIGHT];
    all[..4].copy_from_slice(&first);
    all[4..].copy_from_slice(&second);
    Some(all)
}

// Four samples of so many steps each, held as one number.
fn four<const STEPS: u32>(bits: &mut Bits<'_>) -> Option<[i32; 4]> {
    let mut number = bits.take(const { STEPS.pow(4).ilog2() as usize + 1 });
    let samples = std::array::from_fn(|_| {
        let step = number % STEPS;
        number /= STEPS;
        step as i32 - (STEPS / 2) as i32
    });
    (number == 0).then_some(samples)
}

#[cfg(test)]
mod tests;
