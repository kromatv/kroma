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

    /// The same by `samples` too, the first of the track, which may hold what the
    /// configuration does not tell. It reads no more of them than it takes. `None` where
    /// one of those is not read here, or where they all say too little.
    pub fn told_by(mut self, samples: impl Iterator<Item: AsRef<[u8]>>) -> Option<Self> {
        /// Enough of a track that tells all it has in the first.
        const SURE: usize = 8;
        let mut decoder = Decoder::<STEREO>::new(&self);
        let mut read = Vec::new();
        for sample in samples {
            if read.len() >= SURE && self.is_known() {
                break;
            }
            if !decoder.is_whole(sample.as_ref()) {
                return None;
            }
            self.learn(decoder.heads());
            read.push(sample);
        }
        (self.is_known() && self.reads(&read)).then_some(self)
    }

    /// Whether all that it takes to read the track is told. Where it is not, the samples
    /// of the track may do it.
    pub fn is_known(&self) -> bool {
        let is_told = |heads: &Vec<Option<Head>>| heads.iter().any(Option::is_some);
        self.heads.as_ref().is_none_or(is_told)
    }

    // Keeps the first that each channel goes by.
    fn learn(&mut self, heads: Option<Vec<Option<Head>>>) {
        if let (Some(known), Some(heads)) = (&mut self.heads, heads) {
            known.resize(heads.len(), None);
            let each = known.iter_mut().zip(heads);
            each.for_each(|(known, head)| *known = known.or(head));
        }
    }

    // Whether those before the one that told how the high notes are made are read by it too.
    fn reads(&self, samples: &[impl AsRef<[u8]>]) -> bool {
        let mut decoder = Decoder::<STEREO>::new(self);
        let mut each = samples.iter();
        self.heads.is_none() || each.all(|sample| decoder.is_whole(sample.as_ref()))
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
