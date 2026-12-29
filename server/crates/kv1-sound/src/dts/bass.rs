use super::tables::{BASS, SCALES};
use crate::bits::Bits;

/// How many samples of it the filter reaches over, at the most.
const REACH: usize = 8;
const FILTER: usize = 2 * BASS.len();
/// The most samples of it that come with eight samples of each band, and with a
/// part of a frame.
const EIGHT_LAST: usize = 256;
const MOST: usize = 4 * 4;

/// The bass a film has beside its channels, held as one sample for many.
pub(super) struct Bass {
    samples: [f32; REACH + MOST],
    count: usize,
    /// How many samples of sound each lasts.
    lasting: usize,
}

impl Bass {
    pub(super) fn new() -> Self {
        Self {
            samples: [0.0; REACH + MOST],
            count: 0,
            lasting: 0,
        }
    }

    /// Reads those of a part of a frame, `each` with eight samples of the bands.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        (each, eights): (usize, usize),
    ) -> Option<()> {
        const STEP: f32 = 0.035;
        self.samples.copy_within(self.count..self.count + REACH, 0);
        self.count = each * eights;
        if self.count == 0 {
            return Some(());
        }
        self.lasting = EIGHT_LAST / each;
        let samples = &mut self.samples[REACH..][..self.count];
        samples
            .iter_mut()
            .for_each(|sample| *sample = bits.signed(8) as f32);
        let scale = *SCALES.get(bits.take(8) as usize)? as f32 * STEP;
        samples.iter_mut().for_each(|sample| *sample *= scale);
        Some(())
    }

    /// The sound of the part that was read, sample by sample.
    pub(super) fn sound(&self) -> impl Iterator<Item = f32> + '_ {
        // As loud as 16 bits can be, where the bands are as loud as 24 can.
        const LOUDNESS: f32 = 1.0 / 256.0;
        let lasting = self.lasting.max(1);
        let louder = LOUDNESS * lasting as f32 / 64.0;
        let filter = |at: usize| BASS[at.min(FILTER - 1 - at)];
        (0..self.count).flat_map(move |nth| {
            (0..lasting).map(move |at| {
                let past = (at..FILTER).step_by(lasting).enumerate();
                let sum =
                    past.map(|(back, place)| self.samples[REACH + nth - back] * filter(place));
                sum.sum::<f32>() * louder
            })
        })
    }
}

#[cfg(test)]
mod tests;
