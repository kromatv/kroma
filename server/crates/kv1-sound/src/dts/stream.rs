use super::frame::Frame;

/// What the first sample of a DTS track says of all of it.
#[derive(Clone, Debug, PartialEq, Eq)]
pub struct Stream {
    frame: Frame,
}

impl Stream {
    /// Reads the frame `sample` begins with, or `None` where it begins with none.
    pub fn of(sample: &[u8]) -> Option<Self> {
        Frame::read(sample).map(|frame| Self { frame })
    }

    /// How long a sample of the track lasts.
    pub fn lasting(&self) -> u32 {
        self.frame.lasting() as u32
    }

    /// How many samples of each channel make a second.
    pub fn rate(&self) -> u32 {
        self.frame.rate
    }
}

#[cfg(test)]
mod tests;
