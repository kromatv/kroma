use super::frame::Frame;

const SAMPLES_IN_BLOCK: u32 = 256;
const RATES: [u32; 4] = [48_000, 44_100, 32_000, 24_000];

/// What the first sample of a Dolby track says of all of it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stream {
    frames: Vec<Frame>,
}

impl Stream {
    /// Reads the frames of `sample`, or `None` where it holds none.
    pub fn of(sample: &[u8]) -> Option<Self> {
        let mut frames = Vec::new();
        let mut rest = sample;
        while let Some(frame) = Frame::read(rest) {
            frames.push(frame);
            rest = rest.get(frame.size..).unwrap_or_default();
        }
        frames.first().filter(|frame| !frame.is_dependent)?;
        Some(Self { frames })
    }

    /// How long a sample of the track lasts.
    pub fn lasting(&self) -> u32 {
        let alone = self.frames.iter().filter(|frame| !frame.is_dependent);
        alone.map(|frame| frame.blocks * SAMPLES_IN_BLOCK).sum()
    }

    /// How many samples of each channel make a second.
    pub fn rate(&self) -> u32 {
        RATES[self.frames[0].rate_code as usize]
    }

    /// The content of the `dac3` box of an AC-3 track.
    pub fn dac3(&self) -> [u8; 3] {
        let first = &self.frames[0];
        let told = first.rate_code << 22
            | first.version << 17
            | first.service << 14
            | first.layout << 11
            | u32::from(first.has_bass) << 10
            | first.size_code >> 1 << 5;
        let [_, high, middle, low] = told.to_be_bytes();
        [high, middle, low]
    }

    /// The content of the `dec3` box of an E-AC-3 track.
    pub fn dec3(&self) -> Vec<u8> {
        let first = &self.frames[0];
        let further: Vec<&Frame> = self
            .frames
            .iter()
            .filter(|frame| frame.is_dependent)
            .collect();
        let size: usize = self.frames.iter().map(|frame| frame.size).sum();
        let kbps = size as u32 * 8 * (self.rate() / 100) / self.lasting().max(1) / 10;
        let mut record = ((kbps.min(0x1FFF) as u16) << 3).to_be_bytes().to_vec();
        record.extend([
            (first.rate_code << 6 | first.version << 1) as u8,
            (first.service << 4 | first.layout << 1 | u32::from(first.has_bass)) as u8,
        ]);
        let places = further
            .iter()
            .fold(0, |places, frame| places | frame.places);
        match further.len() as u32 {
            0 => record.push(0),
            count => record.extend(((count << 9 | located(places)) as u16).to_be_bytes()),
        }
        if let Some(objects) = self.frames.iter().find_map(|frame| frame.objects) {
            record.extend([1, objects]);
        }
        record
    }
}

// The nine channels `dec3` has a bit for, out of the sixteen a frame names.
fn located(places: u32) -> u32 {
    const OF_FRAME: [u32; 9] = [5, 6, 7, 8, 9, 10, 11, 12, 14];
    OF_FRAME
        .iter()
        .enumerate()
        .filter(|(_, bit)| places >> (15 - **bit) & 1 == 1)
        .map(|(index, _)| 1 << index)
        .sum()
}

#[cfg(test)]
mod tests;
