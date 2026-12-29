use super::blocks::{Blocks, Place};
use super::frame::Frame;
use super::mixer::Mixer;
use crate::bits::Bits;
use crate::check::is_intact;
use crate::reader::Reader;

const UNKNOWN_RATE: usize = 3;

/// Dolby sound read for so many speakers.
pub(crate) struct Decoder<const SPEAKERS: usize> {
    blocks: Blocks,
    mixer: Mixer<SPEAKERS>,
}

impl<const SPEAKERS: usize> Decoder<SPEAKERS> {
    pub(crate) fn new() -> Self {
        Self {
            blocks: Blocks::default(),
            mixer: Mixer::new(),
        }
    }

    fn read_frame(&mut self, frame: &Frame, whole: Option<&[u8]>, sound: &mut Vec<f32>) {
        let blocks = frame.blocks as usize;
        let read = whole.map_or(0, |whole| self.read_blocks(frame, whole, sound));
        if read < blocks {
            self.mixer.silence(blocks - read, sound);
        }
    }

    // How many blocks could be read.
    fn read_blocks(&mut self, frame: &Frame, whole: &[u8], sound: &mut Vec<f32>) -> usize {
        let mut bits = Bits::at(whole, frame.body);
        let plan = self.blocks.begin(&mut bits, frame);
        for at in 0..frame.blocks as usize {
            let Some(is_halved) = self.blocks.read(
                &mut bits,
                Place {
                    frame,
                    plan: &plan,
                    at,
                },
            ) else {
                return at;
            };
            let how = (&is_halved, self.blocks.loudness);
            self.mixer.mix((frame, &self.blocks.channels), how, sound);
        }
        frame.blocks as usize
    }
}

impl<const SPEAKERS: usize> Reader for Decoder<SPEAKERS> {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let mut rest = sample;
        while !rest.is_empty() {
            let Some((frame, whole)) = next(rest) else {
                rest = &rest[1..];
                continue;
            };
            if !frame.is_dependent && frame.rate != UNKNOWN_RATE {
                self.read_frame(&frame, whole, sound);
            }
            rest = rest.get(frame.size..).unwrap_or_default();
        }
    }
}

// The frame `bytes` begin with, and all of it where nothing is missing or
// damaged. What only looks like the beginning of one is none.
fn next(bytes: &[u8]) -> Option<(Frame, Option<&[u8]>)> {
    let frame = Frame::read(bytes)?;
    let whole = bytes
        .get(..frame.size)
        .filter(|whole| is_intact(&whole[2..]));
    let after = bytes.get(frame.size..).unwrap_or_default();
    let is_one = whole.is_some() || after.is_empty() || Frame::read(after).is_some();
    is_one.then_some((frame, whole))
}

#[cfg(test)]
mod tests;
