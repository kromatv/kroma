use crate::form::Form;
use crate::reader::Reader;
use crate::room::{CINEMA, STEREO};
use crate::{aac, dolby, dts, flac, opus, truehd};

/// What the first sample of a track of sound says of all of it.
#[derive(Clone, Debug, PartialEq)]
pub enum Stream {
    /// AAC of low complexity.
    Aac(aac::Stream),
    /// AC-3 or E-AC-3.
    Dolby(dolby::Stream),
    /// DTS, or the DTS that a DTS-HD track holds.
    Dts(dts::Stream),
    /// FLAC.
    Flac(flac::Stream),
    /// Opus.
    Opus(opus::Stream),
    /// TrueHD, read by the stereo mix that its maker put in it.
    TrueHd(truehd::Stream),
}

impl Stream {
    /// How many samples of sound one of the track lasts.
    pub fn lasting(&self) -> u32 {
        match self {
            Self::Aac(stream) => stream.lasting(),
            Self::Dolby(stream) => stream.lasting(),
            Self::Dts(stream) => stream.lasting(),
            Self::Flac(stream) => stream.lasting(),
            Self::Opus(stream) => stream.lasting(),
            Self::TrueHd(stream) => stream.lasting(),
        }
    }

    /// How many samples of each channel make a second.
    pub fn rate(&self) -> u32 {
        match self {
            Self::Aac(stream) => stream.rate(),
            Self::Dolby(stream) => stream.rate(),
            Self::Dts(stream) => stream.rate(),
            Self::Flac(stream) => stream.rate(),
            Self::Opus(_) => opus::RATE,
            Self::TrueHd(stream) => stream.rate(),
        }
    }

    /// How many samples before a moment have to be read for it to sound as it does to
    /// one who reads the track from its beginning.
    pub fn warm(&self) -> u32 {
        /// What DTS takes, the longest of the others.
        const USUAL: u32 = 12_288;
        match self {
            Self::Aac(stream) => stream.warm().max(USUAL),
            _ => USUAL,
        }
    }

    pub(crate) fn reader(&self, form: Form) -> Box<dyn Reader> {
        match form {
            Form::Stereo => self.read_for::<STEREO>(),
            Form::Cinema | Form::Room => self.read_for::<CINEMA>(),
        }
    }

    pub(crate) fn read_for<const SPEAKERS: usize>(&self) -> Box<dyn Reader> {
        match self {
            Self::Aac(stream) => Box::new(aac::Decoder::<SPEAKERS>::new(stream)),
            Self::Dolby(_) => Box::new(dolby::Decoder::<SPEAKERS>::new()),
            Self::Dts(_) => Box::new(dts::Decoder::<SPEAKERS>::new()),
            Self::Flac(stream) => Box::new(flac::Decoder::<SPEAKERS>::new(stream)),
            Self::Opus(stream) => Box::new(opus::Decoder::<SPEAKERS>::new(stream)),
            Self::TrueHd(stream) => Box::new(truehd::Decoder::<SPEAKERS>::new(stream)),
        }
    }
}

#[cfg(test)]
mod tests;
