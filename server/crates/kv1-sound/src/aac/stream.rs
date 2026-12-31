use super::layout::{Element, elements};
use crate::bits::Bits;

/// What the configuration of an AAC track says of it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stream {
    rate: u32,
    elements: Vec<Element>,
}

impl Stream {
    /// Reads what a decoder of the track is given first, or `None` where it is not
    /// low complexity AAC at 44.1 or 48 kHz in frames of 1024 samples.
    pub fn of(config: &[u8]) -> Option<Self> {
        const LOW_COMPLEXITY: u32 = 2;
        const HEAD: usize = 5 + 4 + 4;
        let mut told = Bits::at(config, 0);
        let kind = told.take(5);
        let rate = match told.take(4) {
            3 => 48_000,
            4 => 44_100,
            _ => return None,
        };
        let is_shorter = Bits::at(config, HEAD).flag();
        if kind != LOW_COMPLEXITY || is_shorter {
            return None;
        }
        Some(Self {
            rate,
            elements: elements(&mut Bits::at(config, 0))?,
        })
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
}

#[cfg(test)]
mod tests;
