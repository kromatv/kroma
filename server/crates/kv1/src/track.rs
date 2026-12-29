use std::ops::Range;

/// What the picture or the sound of a track is coded as.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Codec {
    H264,
    H265,
    Av1,
    Vp9,
    Aac,
    Ac3,
    Eac3,
    Dts,
    TrueHd,
    Flac,
    Opus,
    Mp3,
    Other,
}

/// The language of a track that says none.
pub(crate) const NO_LANGUAGE: [u8; 3] = *b"und";

/// The place of the picture among the tracks a player is given. Those of sound
/// come after it.
pub(crate) const PICTURE: usize = 0;

/// One picture or sound track of a film.
#[derive(Clone, Debug)]
pub(crate) struct Track {
    pub(crate) codec: Codec,
    pub(crate) kind: Kind,
    /// The decoder's configuration, as the codec's own record writes it.
    pub(crate) config: Vec<u8>,
    /// How many ticks of its clock make a second.
    pub(crate) scale: u32,
    pub(crate) size: (u16, u16),
    /// Boxes of an MP4 sample entry that say more of the picture: its colours,
    /// the shape of its pixels, its Dolby Vision profile.
    pub(crate) described: Vec<u8>,
    pub(crate) rate: u32,
    pub(crate) channels: u16,
    /// How long a sample lasts in nanoseconds, or 0 where the file does not say.
    pub(crate) lasting: u64,
    /// How many ticks the file has its samples later than they are heard.
    pub(crate) late: i64,
    /// The start every sample of the file leaves out.
    pub(crate) prefix: Vec<u8>,
    pub(crate) number: u64,
    /// The language it is in, by the three letters of ISO 639-2.
    pub(crate) language: [u8; 3],
    /// What all its samples come to, where the file says.
    pub(crate) weight: Option<Weight>,
}

/// How many samples a track has, and how many bytes they are.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Weight {
    pub(crate) samples: u64,
    pub(crate) bytes: u64,
}

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) enum Kind {
    Picture,
    Sound,
    Neither,
}

/// Where a sample sits in the bytes that were read, and when it is shown or
/// heard, on the clock of its track.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Sample {
    /// The place of its track among those a player is given.
    pub(crate) of: usize,
    pub(crate) time: i64,
    pub(crate) is_key: bool,
    pub(crate) at: usize,
    pub(crate) len: usize,
}

impl Sample {
    pub(crate) fn range(&self) -> Range<usize> {
        self.at..self.at + self.len
    }
}

/// A picture that is decoded without any before it.
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub(crate) struct Key {
    pub(crate) time: i64,
    /// Where its reader takes up the film for it.
    pub(crate) place: u64,
}

#[cfg(test)]
pub(crate) mod testing;
