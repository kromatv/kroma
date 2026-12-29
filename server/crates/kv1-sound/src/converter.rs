use crate::aac::{DELAY, Encoder};
use crate::leveller::{Leveller, Levels};
use crate::reader::Reader;
use crate::stream::Stream;

const IN_A_FRAME: u64 = 1024;
const KBPS: f32 = 192.0;

/// How many samples of each channel an AAC frame holds.
pub const STEP: u32 = IN_A_FRAME as u32;

/// The sound of a film made into stereo AAC as it is read. Every converter of a
/// track cuts its frames at the same places, whichever block it begins with.
pub struct Converter {
    reader: Box<dyn Reader>,
    leveller: Option<Leveller>,
    coder: Encoder,
    at: u64,
    first: u64,
    skip: usize,
    heard: Vec<f32>,
}

/// The frames made of one run of blocks, one after the other.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Frames {
    /// When the first begins, in samples.
    pub from: u64,
    /// How long each is, in bytes.
    pub sizes: Vec<u32>,
    /// All of them, one after the other.
    pub bytes: Vec<u8>,
}

impl Converter {
    /// Whether sound at `rate` can be made into AAC here.
    pub fn takes(rate: u32) -> bool {
        matches!(rate, 44_100 | 48_000)
    }

    /// What an AAC decoder reads before any frame.
    pub fn config(rate: u32) -> [u8; 2] {
        const LOW_COMPLEXITY: u16 = 2 << 11;
        const STEREO: u16 = 2 << 3;
        let rate = if rate == 44_100 { 4 } else { 3 };
        (LOW_COMPLEXITY | rate << 7 | STEREO).to_be_bytes()
    }

    /// `at` is the sample the first block begins on, and `opening` the one the
    /// track does.
    pub fn new(stream: &Stream, (opening, at): (u64, u64)) -> Self {
        let past = at.saturating_sub(opening) % IN_A_FRAME;
        let skip = (IN_A_FRAME - past) % IN_A_FRAME;
        Self {
            reader: stream.reader(),
            leveller: None,
            coder: Encoder::new(stream.rate(), KBPS),
            at: at + skip,
            first: at + skip + DELAY,
            skip: skip as usize * 2,
            heard: Vec::with_capacity(1 << 15),
        }
    }

    /// The same, whose sound is held down as `levels` say.
    pub fn levelled(self, rate: u32, levels: &Levels) -> Self {
        Self {
            leveller: Some(Leveller::new(rate, levels)),
            ..self
        }
    }

    /// The sample the next block is expected to begin on.
    pub fn due(&self) -> u64 {
        self.at + self.heard.len() as u64 / 2 - self.skip as u64 / 2
    }

    /// The frames that `blocks`, the next ones of the track, are enough for. What is
    /// left of them waits for the next call. A damaged block is heard as silence.
    pub fn convert<'a>(&mut self, blocks: impl Iterator<Item = &'a [u8]>) -> Frames {
        let mut frames = Frames::default();
        for block in blocks {
            let before = self.heard.len();
            self.reader.read(block, &mut self.heard);
            if let Some((leveller, sound)) =
                self.leveller.as_mut().zip(self.heard.get_mut(before..))
            {
                leveller.level(sound);
            }
            self.code(&mut frames);
        }
        if frames.sizes.is_empty() {
            frames.from = self.at.saturating_sub(DELAY);
        }
        frames
    }

    /// The frames that were still waiting for what follows them, at the end of a
    /// track.
    pub fn finish(&mut self) -> Frames {
        let mut frames = Frames::default();
        let silence = self.heard.len() + 2 * (DELAY + IN_A_FRAME) as usize;
        self.heard.resize(silence, 0.0);
        self.code(&mut frames);
        frames
    }

    fn code(&mut self, frames: &mut Frames) {
        const PAIRS: usize = 2 * IN_A_FRAME as usize;
        let mut used = self.skip.min(self.heard.len());
        self.skip -= used;
        while let Some(pairs) = self.heard.get(used..used + PAIRS) {
            let frame = self.coder.frame(pairs);
            if self.at >= self.first {
                if frames.sizes.is_empty() {
                    frames.from = self.at - DELAY;
                }
                frames.sizes.push(frame.len() as u32);
                frames.bytes.extend_from_slice(frame);
            }
            used += PAIRS;
            self.at += IN_A_FRAME;
        }
        self.heard.drain(..used);
    }
}

#[cfg(test)]
mod tests;
