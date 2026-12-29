use crate::bits::Bits;

const TOLD: usize = 34;

/// What the configuration of a FLAC track says of it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stream {
    told: [u8; TOLD],
}

impl Stream {
    /// Reads what a Matroska track or the `dfLa` box of an MP4 one begins with, or
    /// `None` where its frames are not all as long.
    pub fn of(config: &[u8]) -> Option<Self> {
        const NAME: &[u8] = b"fLaC";
        const VERSION: &[u8] = &[0; 4];
        const KIND: u8 = 0x7F;
        let blocks = config.strip_prefix(NAME).or(config.strip_prefix(VERSION))?;
        let (head, rest) = blocks.split_first_chunk::<4>()?;
        let stream = Self {
            told: *rest.first_chunk()?,
        };
        let [shortest, longest] = [0, 16].map(|at| stream.number(at, 16));
        (head[0] & KIND == 0 && shortest == longest && longest > 0).then_some(stream)
    }

    /// How long a sample of the track lasts.
    pub fn lasting(&self) -> u32 {
        self.number(16, 16)
    }

    /// How many samples of each channel make a second.
    pub fn rate(&self) -> u32 {
        self.number(80, 20)
    }

    /// The content of the `dfLa` box of its track.
    pub fn dfla(&self) -> Vec<u8> {
        const LAST: u8 = 0x80;
        [&[0, 0, 0, 0, LAST, 0, 0, TOLD as u8][..], &self.told].concat()
    }

    /// How many bits a sample of a channel has.
    pub(super) fn depth(&self) -> u32 {
        self.number(103, 5) + 1
    }

    fn number(&self, at: usize, width: usize) -> u32 {
        Bits::at(&self.told, at).take(width)
    }
}

#[cfg(test)]
mod tests;
