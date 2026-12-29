use crate::reader::Reader;
use crate::{dolby, dts, flac, opus, truehd};

/// What the first sample of a track of sound says of all of it.
#[derive(Clone, Debug, PartialEq)]
pub enum Stream {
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
            Self::Dolby(stream) => stream.rate(),
            Self::Dts(stream) => stream.rate(),
            Self::Flac(stream) => stream.rate(),
            Self::Opus(_) => opus::RATE,
            Self::TrueHd(stream) => stream.rate(),
        }
    }

    pub(crate) fn reader(&self) -> Box<dyn Reader> {
        match self {
            Self::Dolby(_) => Box::new(dolby::Decoder::new()),
            Self::Dts(_) => Box::new(dts::Decoder::new()),
            Self::Flac(stream) => Box::new(flac::Decoder::new(stream)),
            Self::Opus(stream) => Box::new(opus::Decoder::new(stream)),
            Self::TrueHd(stream) => Box::new(truehd::Decoder::new(stream)),
        }
    }
}

#[cfg(test)]
mod tests;
