use super::packet::Packet;

/// What the configuration of an Opus track says of it, and its first sample.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stream {
    /// How many samples come before those that are heard.
    before: u16,
    /// The rate it was made from.
    rate: u32,
    /// In 256ths of a decibel.
    louder: i16,
    family: u8,
    streams: Streams,
    lasting: u32,
}

/// The streams of a track, and which of their channels each of its own is.
#[derive(Clone, Debug, PartialEq, Eq)]
pub(super) struct Streams {
    pub(super) count: u8,
    /// How many of them, the first ones, have two channels.
    pub(super) pairs: u8,
    /// `SILENT` for one that none has.
    pub(super) places: Vec<u8>,
}

pub(super) const SILENT: u8 = 255;

impl Streams {
    // A track of one channel or two is one stream, and says nothing of it.
    fn read(family: u8, channels: u8, told: &[u8]) -> Option<Self> {
        if family == 0 {
            return Some(Self {
                count: 1,
                pairs: channels - 1,
                places: (0..channels).collect(),
            });
        }
        let (&[count, pairs], places) = told.split_first_chunk()?;
        let places = places.get(..channels.into())?;
        let there = count.checked_add(pairs)?;
        let are_there = places
            .iter()
            .all(|place| *place < there || *place == SILENT);
        (count > 0 && pairs <= count && are_there).then(|| Self {
            count,
            pairs,
            places: places.to_vec(),
        })
    }
}

impl Stream {
    /// Reads what a Matroska track or the `dOps` box of an MP4 one begins with,
    /// beside the first sample of the track.
    pub fn of(config: &[u8], sample: &[u8]) -> Option<Self> {
        const NAME: &[u8] = b"OpusHead";
        const NEWEST: u8 = 15;
        let named = config.strip_prefix(NAME);
        let (head, table) = named.unwrap_or(config).split_first_chunk::<11>()?;
        let [version, channels, .., family] = *head;
        let number = |bytes: &[u8]| {
            let whole = |number, byte: &u8| number << 8 | u32::from(*byte);
            match named {
                Some(_) => bytes.iter().rev().fold(0, whole),
                None => bytes.iter().fold(0, whole),
            }
        };
        let most = *[2, 8].get(usize::from(family))?;
        if version > NEWEST || !(1..=most).contains(&channels) {
            return None;
        }
        let streams = Streams::read(family, channels, table)?;
        let (first, _) = Packet::read(sample, streams.count > 1)?;
        Some(Self {
            before: number(&head[2..4]) as u16,
            rate: number(&head[4..8]),
            louder: number(&head[8..10]) as i16,
            family,
            streams,
            lasting: first.lasting(),
        })
    }

    /// How long a sample of the track lasts.
    pub fn lasting(&self) -> u32 {
        self.lasting
    }

    /// The content of the `dOps` box of its track.
    pub fn dops(&self) -> Vec<u8> {
        let mut told = vec![0, self.streams.places.len() as u8];
        told.extend(self.before.to_be_bytes());
        told.extend(self.rate.to_be_bytes());
        told.extend(self.louder.to_be_bytes());
        told.push(self.family);
        if self.family > 0 {
            told.extend([self.streams.count, self.streams.pairs]);
            told.extend(&self.streams.places);
        }
        told
    }

    pub(super) fn streams(&self) -> &Streams {
        &self.streams
    }

    /// How many times louder than its streams the track is.
    pub(super) fn louder(&self) -> f32 {
        const DECIBELS: f32 = 256.0 * 20.0;
        10f32.powf(f32::from(self.louder) / DECIBELS)
    }
}

#[cfg(test)]
mod tests;
