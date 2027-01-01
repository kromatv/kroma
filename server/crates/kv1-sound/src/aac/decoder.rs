mod channel;
mod overlap;
mod pair;
mod parts;
mod ruler;
mod shape;
mod shaping;

use super::highs::{Channels, Head, Highs};
use super::layout::{ALONE, LOW, PAIR, listed};
use super::stream::Stream;
use super::{END, LINES};
use crate::bits::Bits;
use crate::reader::Reader;
use crate::room::{Gain, Place, add};
use channel::{Channel, NOISE};
use overlap::{Before, Overlap};
use pair::Common;
use parts::Parts;
use ruler::Ruler;

const DATA: u32 = 4;
const LISTED: u32 = 5;
const FILL: u32 = 6;

/// AAC sound read for so many speakers.
pub(crate) struct Decoder<const SPEAKERS: usize> {
    parts: Parts,
    gains: Vec<Gain<SPEAKERS>>,
    before: Vec<Before>,
    overlap: Overlap,
    noise: Noise,
    ruler: &'static Ruler,
    /// None where the track tells all it has as it is.
    highs: Option<Highs<SPEAKERS>>,
}

impl<const SPEAKERS: usize> Decoder<SPEAKERS> {
    pub(crate) fn new(stream: &Stream) -> Self {
        let (parts, places) = Parts::of(stream);
        let gains: Vec<_> = places.into_iter().map(Place::gain::<SPEAKERS>).collect();
        let highs = stream.heads().map(|heads| {
            let each = (0..gains.len()).map(|at| heads.get(at).copied().flatten());
            Highs::new(stream.rate(), &each.collect::<Vec<_>>())
        });
        Self {
            parts,
            before: gains.iter().map(|_| Before::default()).collect(),
            gains,
            overlap: Overlap::new(),
            noise: Noise(1),
            ruler: Ruler::of(stream.rate(), highs.is_some()),
            highs,
        }
    }

    /// How each channel tells its high notes, as far as was read. None where there are none
    /// to be.
    pub(in crate::aac) fn heads(&self) -> Option<Vec<Option<Head>>> {
        self.highs.as_ref().map(Highs::heads)
    }

    /// Whether a frame is read to its end.
    pub(crate) fn is_whole(&mut self, frame: &[u8]) -> bool {
        self.channels(frame).is_some()
    }

    // What a frame has of each channel, or `None` where it is damaged.
    fn channels(&mut self, frame: &[u8]) -> Option<Vec<Option<Channel>>> {
        let mut channels: Vec<Option<Channel>> = self.gains.iter().map(|_| None).collect();
        let mut parts = self.parts.clone();
        let mut bits = Bits::at(frame, 0);
        let mut last = None;
        self.highs.iter_mut().for_each(Highs::begin);
        while bits.passed() < 8 * frame.len() {
            match bits.take(3) {
                kind @ (ALONE | PAIR | LOW) => {
                    let (first, read) = self.element(&mut bits, (kind, &mut parts))?;
                    last = Some((first, read.len()));
                    channels[first..]
                        .iter_mut()
                        .zip(read)
                        .for_each(|(at, read)| *at = Some(read));
                }
                FILL => self.fill(&mut bits, last.take())?,
                kind @ (DATA | LISTED) => pass(&mut bits, kind),
                END => return Some(channels),
                _ => return None,
            }
        }
        None
    }

    // The next element of that kind, and the first of its channels.
    fn element(
        &mut self,
        bits: &mut Bits<'_>,
        (kind, parts): (u32, &mut Parts),
    ) -> Option<(usize, Vec<Channel>)> {
        let first = parts.take((kind, bits.take(4)))?;
        let common = if kind == PAIR && bits.flag() {
            Some(Common::read(bits, self.ruler)?)
        } else {
            None
        };
        let shape = common.as_ref().map(|common| &common.shape);
        let count = if kind == PAIR { 2 } else { 1 };
        let read = (0..count).map(|_| {
            let mut channel = Channel::read(bits, shape, self.ruler)?;
            self.noise.fill(&mut channel);
            Some(channel)
        });
        let mut channels: Vec<Channel> = read.collect::<Option<_>>()?;
        if let (Some(common), [left, right]) = (&common, &mut channels[..]) {
            common.set_apart([left, right]);
        }
        channels.iter_mut().for_each(Channel::filter);
        Some((first, channels))
    }

    // The samples of each channel, none at all for a silent one.
    fn heard(&mut self, frame: &[u8]) -> Vec<Vec<f32>> {
        let Some(channels) = self.channels(frame) else {
            self.before.fill_with(Before::default);
            return vec![Vec::new(); self.before.len()];
        };
        let overlap = &mut self.overlap;
        let each = channels
            .iter()
            .zip(&mut self.before)
            .map(|(channel, before)| match channel {
                Some(Channel { shape, lines, .. }) => overlap.heard((shape, lines), before),
                None => std::mem::take(before).left(),
            });
        each.collect()
    }

    // Goes past what a frame is filled up with, which may be the high notes of the element
    // it comes after.
    fn fill(&mut self, bits: &mut Bits<'_>, after: Option<Channels>) -> Option<()> {
        const MOST: u32 = 15;
        let bytes = match bits.take(4) {
            MOST => MOST - 1 + bits.take(8),
            count => count,
        };
        let from = bits.clone();
        bits.skip(8 * bytes as usize);
        match (&mut self.highs, after) {
            (Some(highs), Some(after)) if bytes > 0 => {
                highs.read(&mut from.clone(), after, bytes as usize)
            }
            _ => Some(()),
        }
    }
}

impl<const SPEAKERS: usize> Reader for Decoder<SPEAKERS> {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let from = sound.len();
        let lasting = if self.highs.is_some() {
            2 * LINES
        } else {
            LINES
        };
        sound.resize(from + SPEAKERS * lasting, 0.0);
        let heard = self.heard(sample);
        match &mut self.highs {
            Some(highs) => highs.play(&heard, &self.gains, &mut sound[from..]),
            None => add(&heard, (&self.gains, 1.0), &mut sound[from..]),
        }
    }
}

// Goes past what is no sound: data of any other use, or the channels listed once more.
fn pass(bits: &mut Bits<'_>, kind: u32) {
    const MOST: u32 = 255;
    let bytes = if kind == DATA {
        bits.skip(4);
        let is_aligned = bits.flag();
        let count = match bits.take(8) {
            MOST => MOST + bits.take(8),
            count => count,
        };
        align(bits, is_aligned);
        count
    } else {
        listed(bits);
        align(bits, true);
        bits.take(8)
    };
    bits.skip(8 * bytes as usize);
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
