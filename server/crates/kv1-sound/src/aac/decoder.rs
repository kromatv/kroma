mod channel;
mod overlap;
mod pair;
mod shape;
mod shaping;

use super::LINES;
use super::layout::{ALONE, Element, LOW, PAIR, listed};
use super::stream::Stream;
use crate::bits::Bits;
use crate::reader::Reader;
use crate::room::{Gain, mix};
use channel::{Channel, NOISE};
use overlap::{Before, Overlap};
use pair::Common;

const COUPLED: u32 = 2;
const DATA: u32 = 4;
const LISTED: u32 = 5;
const FILL: u32 = 6;

/// AAC sound read for so many speakers.
pub(crate) struct Decoder<const SPEAKERS: usize> {
    /// The kind of each element of a frame, and its first channel.
    elements: Vec<(u32, usize)>,
    gains: Vec<Gain<SPEAKERS>>,
    before: Vec<Before>,
    overlap: Overlap,
    noise: Noise,
    /// The band from which on no noise is shaped.
    highest: usize,
}

impl<const SPEAKERS: usize> Decoder<SPEAKERS> {
    pub(crate) fn new(stream: &Stream) -> Self {
        let elements = stream.elements();
        let places = elements.iter().flat_map(|element| element.places);
        let gains: Vec<_> = places.map(|place| place.gain::<SPEAKERS>()).collect();
        Self {
            elements: first_channels(elements),
            before: gains.iter().map(|_| Before::default()).collect(),
            gains,
            overlap: Overlap::new(),
            noise: Noise(1),
            highest: if stream.rate() == 44_100 { 42 } else { 40 },
        }
    }

    // What a frame has of each channel, or `None` where it is damaged.
    fn channels(&mut self, frame: &[u8]) -> Option<Vec<Option<Channel>>> {
        let mut channels: Vec<Option<Channel>> = self.gains.iter().map(|_| None).collect();
        let mut elements = self.elements.clone().into_iter();
        let mut bits = Bits::at(frame, 0);
        while bits.passed() < 8 * frame.len() {
            match bits.take(3) {
                kind @ (ALONE | PAIR | LOW) => {
                    let (_, first) = elements.find(|(of, _)| *of == kind)?;
                    let read = self.element(&mut bits, kind)?;
                    channels[first..]
                        .iter_mut()
                        .zip(read)
                        .for_each(|(at, read)| *at = Some(read));
                }
                COUPLED => return None,
                other => {
                    if !pass(&mut bits, other) {
                        return Some(channels);
                    }
                }
            }
        }
        None
    }

    fn element(&mut self, bits: &mut Bits<'_>, kind: u32) -> Option<Vec<Channel>> {
        const NUMBER: usize = 4;
        bits.skip(NUMBER);
        let common = if kind == PAIR && bits.flag() {
            Some(Common::read(bits)?)
        } else {
            None
        };
        let shape = common.as_ref().map(|common| &common.shape);
        let count = if kind == PAIR { 2 } else { 1 };
        let read = (0..count).map(|_| {
            let mut channel = Channel::read(bits, shape, self.highest)?;
            self.noise.fill(&mut channel);
            Some(channel)
        });
        let mut channels: Vec<Channel> = read.collect::<Option<_>>()?;
        if let (Some(common), [left, right]) = (&common, &mut channels[..]) {
            common.set_apart([left, right]);
        }
        for channel in &mut channels {
            let filters = std::mem::take(&mut channel.filters);
            filters
                .iter()
                .for_each(|filter| filter.run(&mut channel.lines));
        }
        Some(channels)
    }
}

impl<const SPEAKERS: usize> Reader for Decoder<SPEAKERS> {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let Some(channels) = self.channels(sample) else {
            self.before.fill_with(Before::default);
            return sound.resize(sound.len() + SPEAKERS * LINES, 0.0);
        };
        let overlap = &mut self.overlap;
        let each = channels
            .iter()
            .zip(&mut self.before)
            .map(|(channel, before)| match channel {
                Some(Channel { shape, lines, .. }) => overlap.heard((shape, lines), before),
                None => std::mem::take(before).left(),
            });
        let heard: Vec<Vec<f32>> = each.collect();
        mix(&heard, (&self.gains, 1.0), sound);
    }
}

fn first_channels(elements: &[Element]) -> Vec<(u32, usize)> {
    let mut first = 0;
    let each = elements.iter().map(|element| {
        first += element.places.len();
        (element.kind, first - element.places.len())
    });
    each.collect()
}

// Goes past what is no sound. Says whether there was any, and not the end.
fn pass(bits: &mut Bits<'_>, kind: u32) -> bool {
    const MOST: u32 = 255;
    let bytes = match kind {
        FILL => match bits.take(4) {
            15 => 14 + bits.take(8),
            count => count,
        },
        DATA => {
            bits.skip(4);
            let is_aligned = bits.flag();
            let count = bits.take(8);
            let count = if count == MOST {
                MOST + bits.take(8)
            } else {
                count
            };
            align(bits, is_aligned);
            count
        }
        LISTED => {
            listed(bits);
            align(bits, true);
            bits.take(8)
        }
        _ => return false,
    };
    bits.skip(8 * bytes as usize);
    true
}

fn align(bits: &mut Bits<'_>, is_aligned: bool) {
    if is_aligned {
        bits.skip(bits.passed().next_multiple_of(8) - bits.passed());
    }
}

/// The same noise on every run.
struct Noise(u32);

impl Noise {
    // Puts noise as loud as is told in the bands that are only told so.
    fn fill(&mut self, channel: &mut Channel) {
        for (cell, (_, loud)) in channel
            .shape
            .cells()
            .zip(&channel.told)
            .filter(|(_, told)| told.0 == NOISE)
        {
            for place in cell.places() {
                let lines = &mut channel.lines[place];
                lines.fill_with(|| self.next());
                let energy: f32 = lines.iter().map(|line| line * line).sum();
                let gain = (*loud as f32 / 4.0).exp2() / energy.max(f32::MIN_POSITIVE).sqrt();
                lines.iter_mut().for_each(|line| *line *= gain);
            }
        }
    }

    fn next(&mut self) -> f32 {
        const TIMES: u32 = 1_664_525;
        const MORE: u32 = 1_013_904_223;
        self.0 = self.0.wrapping_mul(TIMES).wrapping_add(MORE);
        self.0.cast_signed() as f32 / i32::MAX as f32
    }
}

#[cfg(test)]
mod tests;
