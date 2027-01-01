use crate::room::{CINEMA, STEREO};
use crate::{aac, dolby};

/// What the sound of a film is made into, for a player that is not given it as it
/// is.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Form {
    /// AAC for a left and a right speaker.
    Stereo,
    /// AC-3 for the six speakers of a home cinema.
    Cinema,
    /// AAC for the same six, for a player that does not read Dolby.
    Room,
}

impl Form {
    /// How many samples of each channel a frame holds.
    pub const fn step(self) -> u32 {
        match self {
            Self::Stereo | Self::Room => aac::SAMPLES as u32,
            Self::Cinema => dolby::SAMPLES as u32,
        }
    }

    /// How many channels a frame holds.
    pub const fn channels(self) -> usize {
        match self {
            Self::Stereo => STEREO,
            Self::Cinema | Self::Room => CINEMA,
        }
    }

    /// How many bits a second takes, about as many in each frame.
    pub const fn pace(self) -> u32 {
        match self {
            Self::Stereo => 192_000,
            Self::Cinema => 640_000,
            Self::Room => 448_000,
        }
    }

    /// Whether sound at `rate` can be made into it.
    pub fn takes(self, rate: u32) -> bool {
        match self {
            Self::Stereo | Self::Room => matches!(rate, 44_100 | 48_000),
            Self::Cinema => rate == 48_000,
        }
    }

    /// What a decoder reads before any frame: the content of the `esds` box of AAC,
    /// or of the `dac3` box of AC-3.
    pub fn config(self, rate: u32) -> Vec<u8> {
        const LOW_COMPLEXITY: u16 = 2 << 11;
        match self {
            Self::Stereo | Self::Room => {
                let rate = if rate == 44_100 { 4 } else { 3 };
                let channels = (self.channels() as u16) << 3;
                let config = LOW_COMPLEXITY | rate << 7 | channels;
                config.to_be_bytes().to_vec()
            }
            Self::Cinema => dolby::CONFIG.to_vec(),
        }
    }
}

#[cfg(test)]
mod tests;
