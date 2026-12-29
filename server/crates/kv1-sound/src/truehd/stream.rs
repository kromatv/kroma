use super::layer::Layer;
use super::loudness::{louder, room};
use super::unit::Unit;

/// What the first unit of a stream says of all of it.
#[derive(Clone, Debug, PartialEq)]
pub struct Stream {
    rate: u32,
    lasting: u32,
    louder: f32,
}

impl Stream {
    /// Reads what a track begins with, or `None` where nothing can be read from
    /// there, or its first layer is no mix of all its channels.
    pub fn of(sample: &[u8]) -> Option<Self> {
        let unit = Unit::read(sample, 0)?;
        let sync = unit.sync?;
        let first = Layer::begin(unit.layers[0]?).filter(Layer::is_a_mix)?;
        room(&first.restart, sync.rooms)?;
        let others =
            unit.layers[1].map(|others| louder(&first, &Layer::begin(others)?, sync.rooms));
        let louder = others.unwrap_or(Some(1.0))?;
        let (rate, lasting, louder) = (sync.rate, sync.lasting, louder as f32);
        Some(Self {
            rate,
            lasting,
            louder,
        })
    }

    /// How long a sample of the track lasts.
    pub fn lasting(&self) -> u32 {
        self.lasting
    }

    /// How many samples of each channel make a second.
    pub fn rate(&self) -> u32 {
        self.rate
    }

    /// How much louder its first layer is heard than it is held, for it to be as
    /// loud as the channels it is mixed from.
    pub(crate) fn louder(&self) -> f32 {
        self.louder
    }
}

#[cfg(test)]
mod tests;
