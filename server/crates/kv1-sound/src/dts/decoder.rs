use super::bands::Part;
use super::coding::Coding;
use super::frame::Frame;
use super::mixer::Mixer;
use super::samples::{EIGHT, Samples};
use crate::bits::Bits;
use crate::reader::Reader;

/// DTS sound read for so many speakers.
pub(crate) struct Decoder<const SPEAKERS: usize> {
    samples: Samples,
    mixer: Mixer<SPEAKERS>,
}

impl<const SPEAKERS: usize> Decoder<SPEAKERS> {
    pub(crate) fn new() -> Self {
        Self {
            samples: Samples::new(),
            mixer: Mixer::new(),
        }
    }

    // How many slots could be read.
    fn read_frame(&mut self, frame: &Frame, bytes: &[u8], sound: &mut Vec<f32>) -> usize {
        let mut bits = Bits::at(bytes, frame.body);
        if !frame.goes_on {
            self.samples.forget();
        }
        let mut read = 0;
        let Some(coding) = Coding::read(&mut bits, frame) else {
            return read;
        };
        for _ in 0..coding.parts {
            let slots = self.read_part(&mut bits, (frame, &coding));
            let Some(slots) = slots.filter(|slots| read + slots <= frame.slots) else {
                break;
            };
            self.mixer.mix((frame, &self.samples), slots, sound);
            read += slots;
        }
        read
    }

    fn read_part(&mut self, bits: &mut Bits<'_>, told: (&Frame, &Coding)) -> Option<usize> {
        let part = Part::read(bits, told)?;
        self.samples.read(bits, told, &part)?;
        Some(part.eights * EIGHT)
    }
}

impl<const SPEAKERS: usize> Reader for Decoder<SPEAKERS> {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let mut rest = sample;
        while let Some(frame) = Frame::read(rest) {
            let read = self.read_frame(&frame, &rest[..frame.size.min(rest.len())], sound);
            if read < frame.slots {
                self.samples.forget();
                self.mixer.silence(frame.slots - read, sound);
            }
            rest = rest.get(frame.size..).unwrap_or_default();
        }
    }
}

#[cfg(test)]
mod tests;
