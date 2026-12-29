use super::layer::Layer;
use super::loudness::{louder, room};
use super::unit::Unit;

/// What the first unit of a stream says of all of it.
#[derive(Clone, Debug, PartialEq)]
pub struct Stream {
    rate: u32,
    lasting: u32,
    mix: Option<f32>,
}

impl Stream {
    /// Reads what a track begins with, or `None` where nothing can be read from
    /// there.
    pub fn of(sample: &[u8]) -> Option<Self> {
        let unit = Unit::read(sample, 0)?;
        let sync = unit.sync?;
        let (first, whole) = begun(unit.layers)?;
        room(&whole.as_ref().unwrap_or(&first).restart, sync.rooms)?;
        let mix = mix(&first, whole.as_ref(), sync.rooms);
        let has_all = whole.is_some_and(|whole| whole.goes_on_from(&first));
        (mix.is_some() || has_all).then_some(Self {
            rate: sync.rate,
            lasting: sync.lasting,
            mix: mix.map(|louder| louder as f32),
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
    /// loud as the channels it is mixed from. `None` where it is no mix of them all.
    pub(super) fn mix(&self) -> Option<f32> {
        self.mix
    }
}

// The first layer, and the second where there is one.
fn begun(layers: [Option<&[u8]>; 2]) -> Option<(Layer, Option<Layer>)> {
    let first = Layer::begin(layers[0]?)?;
    match layers[1] {
        Some(others) => Some((first, Some(Layer::begin(others)?))),
        None => Some((first, None)),
    }
}

// How loud `first` is made to be heard alone, where it is a mix of all there is.
fn mix(first: &Layer, whole: Option<&Layer>, rooms: [u32; 2]) -> Option<f64> {
    match whole {
        _ if !first.is_a_mix() => None,
        Some(whole) => louder(first, whole, rooms),
        None => Some(1.0),
    }
}

#[cfg(test)]
mod tests;
