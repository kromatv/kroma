use std::ops::{Range, RangeInclusive};

use super::MOST;
use super::channel::{Channel, Reading};
use super::layer::Layer;
use super::loudness::room;
use super::params::Params;
use super::stream::Stream;
use super::unit::Unit;
use crate::bits::Bits;
use crate::reader::Reader;
use crate::room::mix;

/// TrueHD sound read into a left and a right channel.
pub(crate) struct Decoder {
    lasting: usize,
    loudness: f32,
    /// What the stream said of itself last.
    layers: usize,
    rooms: [u32; 2],
    /// `None` until there is a place to read from.
    layer: Option<Layer>,
    channels: [Channel; MOST],
    /// Of the unit that is read, and the lowest bits held apart for each matrix.
    samples: Vec<Vec<i32>>,
    low: Vec<Vec<i32>>,
}

impl Decoder {
    pub(crate) fn new(stream: &Stream) -> Self {
        const DEPTH: f32 = 256.0;
        let lasting = stream.lasting() as usize;
        Self {
            lasting,
            loudness: stream.louder() / DEPTH,
            layers: 0,
            rooms: [0; 2],
            layer: None,
            channels: [Channel::default(); MOST],
            samples: vec![vec![0; lasting]; MOST],
            low: vec![vec![0; lasting]; MOST],
        }
    }

    fn read_unit(&mut self, bytes: &[u8], sound: &mut Vec<f32>) -> Option<()> {
        let unit = Unit::read(bytes, self.layers)?;
        if let Some(sync) = unit.sync {
            (self.layers, self.rooms) = (sync.layers, sync.rooms);
        }
        let mut layer = self.layer.take();
        self.read_blocks(&mut layer, unit.layers[0]?)?;
        let layer = self.layer.insert(layer?);
        let count = layer.restart.mixed + 1;
        layer.add_noise(&mut self.samples[count..]);
        for (matrix, low) in layer.params.matrices.iter().zip(&self.low) {
            matrix.mix(&mut self.samples, (&layer.params.unused, low));
        }
        for (channel, up) in self.samples.iter_mut().zip(&layer.params.up[..count]) {
            channel.iter_mut().for_each(|sample| *sample <<= up);
        }
        let gains = room(&layer.restart, self.rooms)?;
        mix(&self.samples[..count], (&gains, self.loudness), sound);
        Some(())
    }

    fn read_blocks(&mut self, layer: &mut Option<Layer>, bytes: &[u8]) -> Option<()> {
        let mut bits = Bits::at(bytes, 0);
        let mut at = 0;
        self.samples
            .iter_mut()
            .chain(&mut self.low)
            .for_each(|samples| samples.fill(0));
        loop {
            at = self.read_block(Layer::go_on(layer, &mut bits)?, &mut bits, at)?;
            if bits.passed() >= 8 * bytes.len() {
                return None;
            }
            if bits.flag() {
                return Some(());
            }
        }
    }

    // Reads the block that begins with the sample `at`, and says where it ends.
    fn read_block(&mut self, layer: &mut Layer, bits: &mut Bits<'_>, at: usize) -> Option<usize> {
        let block = at..at + layer.params.lasting;
        if block.end > self.lasting {
            return None;
        }
        let coded = layer.restart.coded.clone();
        bits.skip(if layer.restart.is_checked { 16 } else { 0 });
        self.read_samples(&layer.params, bits, (coded.clone(), block.clone()))?;
        bits.skip(if layer.restart.is_checked { 8 } else { 0 });
        self.add_foretold(&mut layer.params, (coded, block));
        Some(at + layer.params.lasting)
    }

    fn read_samples(
        &mut self,
        params: &Params,
        bits: &mut Bits<'_>,
        (coded, block): (RangeInclusive<usize>, Range<usize>),
    ) -> Option<()> {
        let codings = params.codings[coded].iter().zip(params.unused);
        let readings: Vec<Reading> = codings
            .map(|(coding, unused)| coding.reading(unused))
            .collect::<Option<_>>()?;
        for at in block {
            for (matrix, low) in params.matrices.iter().zip(&mut self.low) {
                low[at] = i32::from(matrix.has_low_bits && bits.flag());
            }
            for (reading, samples) in readings.iter().zip(&mut self.samples) {
                samples[at] = reading.sample(bits)?;
            }
        }
        Some(())
    }

    fn add_foretold(
        &mut self,
        params: &mut Params,
        (coded, block): (RangeInclusive<usize>, Range<usize>),
    ) {
        let samples = self
            .samples
            .iter_mut()
            .map(|samples| &mut samples[block.clone()]);
        let codings = params.codings[coded].iter_mut().zip(params.unused);
        let channels = self.channels.iter_mut().zip(samples).zip(codings);
        for ((channel, samples), (coding, unused)) in channels {
            channel.add_foretold(coding, unused, samples);
        }
    }
}

impl Reader for Decoder {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let from = sound.len();
        if self.read_unit(sample, sound).is_none() {
            sound.truncate(from);
        }
        sound.resize(from + 2 * self.lasting, 0.0);
    }
}

#[cfg(test)]
mod tests;
