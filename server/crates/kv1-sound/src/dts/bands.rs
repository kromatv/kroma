use super::coding::{Channel, Coding, DEEPEST, Scales};
use super::frame::Frame;
use super::tables::{SCALES, SHARES};
use super::vectors;
use super::{BANDS, CHANNELS};
use crate::bits::Bits;

/// What a part of a frame says of the bands of a channel.
#[derive(Clone, Default)]
pub(super) struct Bands {
    /// What each band that is foretold is foretold from, by the number of the
    /// vector.
    pub(super) foretold: [Option<u16>; BANDS],
    pub(super) depths: [usize; BANDS],
    /// Which eight samples are the first after the band changed how loud it is.
    pub(super) changes: [usize; BANDS],
    pub(super) loudness: [[f32; 2]; BANDS],
    /// How loud the bands are that another channel gives.
    pub(super) shares: [f32; BANDS],
}

/// What a part of a frame says of itself.
pub(super) struct Part {
    /// How many times eight samples each band has.
    pub(super) eights: usize,
    pub(super) channels: [Bands; CHANNELS],
}

impl Part {
    pub(super) fn read(bits: &mut Bits<'_>, (frame, coding): (&Frame, &Coding)) -> Option<Self> {
        let mut part = Self {
            eights: bits.take(2) as usize + 1,
            channels: Default::default(),
        };
        bits.skip(3);
        let told = coding.channels.as_slice();
        part.each(told, |bands, channel| {
            let foretold = &mut bands.foretold[..channel.bands];
            foretold.fill_with(|| bits.flag().then_some(0));
            Some(())
        })?;
        part.each(told, |bands, _| {
            let foretold = bands.foretold.iter_mut().flatten();
            foretold.for_each(|vector| *vector = bits.take(12) as u16);
            Some(())
        })?;
        part.each(told, |bands, channel| bands.read_depths(bits, channel))?;
        if part.eights > 1 {
            part.each(told, |bands, channel| bands.read_changes(bits, channel))?;
        }
        part.each(told, |bands, channel| bands.read_loudness(bits, channel))?;
        part.read_shares(bits, told)?;
        bits.skip(8 * usize::from(frame.has_range) + 16 * usize::from(frame.is_checked));
        Some(part)
    }

    fn each(
        &mut self,
        told: &[Channel],
        mut read: impl FnMut(&mut Bands, &Channel) -> Option<()>,
    ) -> Option<()> {
        let mut pairs = self.channels.iter_mut().zip(told);
        pairs.try_for_each(|(bands, channel)| read(bands, channel))
    }

    fn read_shares(&mut self, bits: &mut Bits<'_>, told: &[Channel]) -> Option<()> {
        let mut held = [None; CHANNELS];
        for (held, _) in held
            .iter_mut()
            .zip(told)
            .filter(|(_, channel)| channel.source.is_some())
        {
            *held = Some(Scales::of(bits.take(3) as usize)?);
        }
        for ((bands, channel), held) in self.channels.iter_mut().zip(told).zip(held) {
            if let Some((source, held)) = channel.source.zip(held) {
                let taken = channel.bands..told[source].bands;
                bands.read_shares(bits, (held, taken))?;
            }
        }
        Some(())
    }
}

impl Bands {
    fn read_depths(&mut self, bits: &mut Bits<'_>, channel: &Channel) -> Option<()> {
        for depth in &mut self.depths[..channel.sampled] {
            *depth = channel.depths.read(bits);
        }
        self.depths
            .iter()
            .all(|depth| *depth <= DEEPEST)
            .then_some(())
    }

    fn read_changes(&mut self, bits: &mut Bits<'_>, channel: &Channel) -> Option<()> {
        let sampled = self.changes.iter_mut().zip(&self.depths);
        for (change, depth) in sampled.take(channel.sampled) {
            if *depth > 0 {
                *change = channel.changes.read(bits) as usize;
            }
        }
        Some(())
    }

    fn read_loudness(&mut self, bits: &mut Bits<'_>, channel: &Channel) -> Option<()> {
        let mut number = 0;
        let mut next = || scale(bits, channel.scales, &mut number);
        for band in 0..channel.sampled.max(channel.bands) {
            let is_sampled = band < channel.sampled;
            if is_sampled && self.depths[band] == 0 {
                continue;
            }
            let first = next()?;
            let changes = is_sampled && self.changes[band] > 0;
            self.loudness[band] = [first, if changes { next()? } else { first }];
        }
        Some(())
    }

    fn read_shares(
        &mut self,
        bits: &mut Bits<'_>,
        (held, taken): (Scales, std::ops::Range<usize>),
    ) -> Option<()> {
        const ALIKE: i32 = 64;
        for share in self.shares.get_mut(taken).unwrap_or_default() {
            let number = match held {
                Scales::Coded(book) => book.read(bits),
                Scales::Coarse => bits.take(6) as i32,
                Scales::Fine => bits.take(7) as i32,
            };
            *share = *SHARES.get(usize::try_from(number + ALIKE).ok()?)?;
        }
        Some(())
    }

    /// How much of the four samples before each one the next holds.
    pub(super) fn prediction(&self, band: usize) -> Option<[f32; 4]> {
        self.foretold[band].map(|vector| vectors::prediction(usize::from(vector)))
    }
}

fn scale(bits: &mut Bits<'_>, held: Scales, number: &mut i32) -> Option<f32> {
    let index = match held {
        Scales::Coded(book) => {
            *number += book.read(bits);
            2 * *number
        }
        Scales::Coarse => 2 * bits.take(6) as i32,
        Scales::Fine => bits.take(7) as i32,
    };
    SCALES
        .get(usize::try_from(index).ok()?)
        .map(|scale| *scale as f32)
}

#[cfg(test)]
mod tests;
