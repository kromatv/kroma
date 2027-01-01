mod config;

use super::decoder::Decoder;
use super::highs::Head;
use super::layout::{Element, elements};
use crate::bits::Bits;
use crate::room::STEREO;
use config::Config;

/// What the configuration of an AAC track says of it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stream {
    rate: u32,
    elements: Vec<Element>,
    /// Whether its channels are told one by one.
    is_listed: bool,
    /// How each channel of HE-AAC tells its high notes, as far as it is known. None for AAC
    /// that has none.
    heads: Option<Vec<Option<Head>>>,
}

impl Stream {
    /// Reads what a decoder of the track is given first, or `None` where it is not low
    /// complexity AAC or HE-AAC, in its second version too, at 44.1 or 48 kHz in frames
    /// of 1024 samples.
    pub fn of(config: &[u8]) -> Option<Self> {
        let told = Config::of(config)?;
        let elements = elements(&mut Bits::at(config, 0))?;
        has_each_once(&elements).then_some(Self {
            rate: told.rate,
            elements,
            is_listed: told.is_listed,
            heads: told.has_highs.then(Vec::new),
        })
    }

    /// The same by `samples` too, some of the first of the track, which may hold what the
    /// configuration does not tell. `None` where one of them is not read here.
    pub fn told_by(mut self, mut samples: impl Iterator<Item: AsRef<[u8]>>) -> Option<Self> {
        let mut decoder = Decoder::<STEREO>::new(&self);
        let all = samples.all(|sample| decoder.is_whole(sample.as_ref()));
        self.heads = decoder.heads();
        let is_known = |heads: &Vec<Option<Head>>| heads.iter().any(Option::is_some);
        (all && self.heads.as_ref().is_none_or(is_known)).then_some(self)
    }

    /// How long a sample of the track lasts.
    pub fn lasting(&self) -> u32 {
        let times = if self.heads.is_some() { 2 } else { 1 };
        times * super::SAMPLES as u32
    }

    /// How many samples it takes before all of the track is heard from a place in it on.
    pub(crate) fn warm(&self) -> u32 {
        /// Coders tell the high notes anew at least this often, and by what changes between.
        const TOLD_ANEW: u32 = 24;
        match self.heads {
            Some(_) => TOLD_ANEW * self.lasting(),
            None => 0,
        }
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

    pub(super) fn heads(&self) -> Option<&[Option<Head>]> {
        self.heads.as_deref()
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
