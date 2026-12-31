use crate::coding::{Coding, Frames};
use crate::hearing::Hearing;
use crate::making::Making;
use crate::stream::Stream;

/// The sound of a film made into another form as it is read. Every converter of a
/// track cuts its frames at the same places, whichever block it begins with.
pub struct Converter {
    hearing: Hearing,
    coding: Coding,
}

impl Converter {
    /// `at` is the sample the first block begins on, and `opening` the one the
    /// track does.
    pub fn new(stream: &Stream, making: impl Into<Making>, (opening, at): (u64, u64)) -> Self {
        let making = making.into();
        Self {
            hearing: Hearing::new(stream, making),
            coding: Coding::new((making, stream.rate()), (opening, at)),
        }
    }

    /// The sample the next block is expected to begin on.
    pub fn due(&self) -> u64 {
        self.coding.due()
    }

    /// The frames that `blocks`, the next ones of the track, are enough for. What is
    /// left of them waits for the next call. A damaged block is heard as silence.
    pub fn convert<'a>(&mut self, blocks: impl Iterator<Item = &'a [u8]>) -> Frames {
        let mut frames = Frames::default();
        for block in blocks {
            self.hearing.hear(block, &mut self.coding.heard);
            self.coding.code(&mut frames);
        }
        self.coding.told(frames)
    }

    /// The frames that were still waiting for what follows them, at the end of a
    /// track.
    pub fn finish(&mut self) -> Frames {
        self.coding.finish()
    }
}

#[cfg(test)]
mod tests;
