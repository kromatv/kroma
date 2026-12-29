use super::params::Params;
use super::restart::Restart;
use crate::bits::Bits;

/// A layer of a stream, from a place it can be read from on.
pub(super) struct Layer {
    pub(super) restart: Restart,
    pub(super) params: Params,
    seed: u32,
}

impl Layer {
    /// Reads what comes before the first block of a layer.
    pub(super) fn begin(bytes: &[u8]) -> Option<Self> {
        let mut layer = None;
        Self::go_on(&mut layer, &mut Bits::at(bytes, 0))?;
        layer
    }

    /// Reads what comes before a block. `None` where there is nothing to go on from,
    /// or for what no coder writes.
    pub(super) fn go_on<'a>(
        layer: &'a mut Option<Self>,
        bits: &mut Bits<'_>,
    ) -> Option<&'a mut Self> {
        let changes = bits.flag();
        if changes && bits.flag() {
            let restart = Restart::read(bits)?;
            *layer = Some(Self {
                seed: restart.seed,
                params: Params::new(),
                restart,
            });
        }
        let layer = layer.as_mut()?;
        if changes {
            layer.params.change(bits, &layer.restart)?;
        }
        Some(layer)
    }

    /// Whether all the channels of the stream are heard in it.
    pub(super) fn is_a_mix(&self) -> bool {
        self.restart.has_noise_channels && *self.restart.coded.start() == 0
    }

    /// Whether no channel of the stream is missing in it and in `first`, the layer
    /// before it.
    pub(super) fn goes_on_from(&self, first: &Self) -> bool {
        let (ours, theirs) = (&self.restart.coded, &first.restart.coded);
        *theirs.start() == 0 && *ours.start() == theirs.end() + 1
    }

    /// Two channels of noise, for the matrices to hide what they round.
    pub(super) fn add_noise(&mut self, channels: &mut [Vec<i32>]) {
        let [first, second, ..] = channels else {
            return;
        };
        for (first, second) in first.iter_mut().zip(second) {
            let (seed, high) = (self.seed, self.seed >> 7 & 0xFFFF);
            *first = i32::from((seed >> 15) as i8) << self.restart.noise;
            *second = i32::from(high as i8) << self.restart.noise;
            self.seed = seed << 16 ^ high ^ high << 5;
        }
    }
}

#[cfg(test)]
mod tests;
