use super::decoder::Decoder;
use super::layout::{Element, elements};
use crate::bits::Bits;
use crate::room::STEREO;

/// What the configuration of an AAC track says of it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stream {
    rate: u32,
    elements: Vec<Element>,
    /// Whether its channels are told one by one.
    is_listed: bool,
}

impl Stream {
    /// Reads what a decoder of the track is given first, or `None` where it is not
    /// low complexity AAC at 44.1 or 48 kHz in frames of 1024 samples.
    pub fn of(config: &[u8]) -> Option<Self> {
        const LOW_COMPLEXITY: u32 = 2;
        let mut told = Bits::at(config, 0);
        let kind = told.take(5);
        let rate = match told.take(4) {
            3 => 48_000,
            4 => 44_100,
            _ => return None,
        };
        let is_listed = told.take(4) == 0;
        let is_shorter = told.flag();
        if kind != LOW_COMPLEXITY || is_shorter {
            return None;
        }
        let elements = elements(&mut Bits::at(config, 0))?;
        has_each_once(&elements).then_some(Self {
            rate,
            elements,
            is_listed,
        })
    }

    /// Whether all of `samples`, some of the first of the track, are read here. They may
    /// hold what the configuration does not tell.
    pub fn reads(&self, mut samples: impl Iterator<Item: AsRef<[u8]>>) -> bool {
        let mut decoder = Decoder::<STEREO>::new(self);
        samples.all(|sample| decoder.is_whole(sample.as_ref()))
    }

    /// How long a sample of the track lasts.
    pub fn lasting(&self) -> u32 {
        super::SAMPLES as u32
    }

    /// How many samples of each channel make a second.
    pub fn rate(&self) -> u32 {
        self.rate
    }

    pub(super) fn elements(&self) -> &[Element] {
        &self.elements
    }

    pub(super) fn is_listed(&self) -> bool {
        self.is_listed
    }
}

// Where two channels that stand alone share a place, they are a left and a right that
// nothing says apart.
fn has_each_once(elements: &[Element]) -> bool {
    let alone = |element: &&Element| element.places.len() == 1;
    let places: Vec<_> = elements
        .iter()
        .filter(alone)
        .map(|element| element.places)
        .collect();
    (0..places.len()).all(|at| !places[..at].contains(&places[at]))
}

#[cfg(test)]
mod tests;
