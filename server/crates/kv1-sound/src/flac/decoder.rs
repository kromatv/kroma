use super::frame::{Frame, Pair};
use super::samples;
use super::stream::Stream;
use crate::bits::Bits;
use crate::check::is_intact;
use crate::reader::Reader;
use crate::room::{AROUND_LEFT, AROUND_RIGHT, BASS, BEHIND, CENTER, Gain, LEFT, RIGHT, mix};

// What a channel of a frame is, by how many there are.
const ROOMS: [&[Gain]; 8] = [
    &[CENTER],
    &[LEFT, RIGHT],
    &[LEFT, RIGHT, CENTER],
    &[LEFT, RIGHT, AROUND_LEFT, AROUND_RIGHT],
    &[LEFT, RIGHT, CENTER, AROUND_LEFT, AROUND_RIGHT],
    &[LEFT, RIGHT, CENTER, BASS, AROUND_LEFT, AROUND_RIGHT],
    &[LEFT, RIGHT, CENTER, BASS, BEHIND, AROUND_LEFT, AROUND_RIGHT],
    &[
        LEFT,
        RIGHT,
        CENTER,
        BASS,
        AROUND_LEFT,
        AROUND_RIGHT,
        AROUND_LEFT,
        AROUND_RIGHT,
    ],
];

/// FLAC sound read into a left and a right channel.
pub(crate) struct Decoder {
    /// What the stream says of its frames.
    depth: u32,
    lasting: usize,
    channels: Vec<Vec<i32>>,
}

impl Decoder {
    pub(crate) fn new(stream: &Stream) -> Self {
        Self {
            depth: stream.depth(),
            lasting: stream.lasting() as usize,
            channels: Vec::new(),
        }
    }

    fn read_frame(&mut self, frame: &Frame, bytes: &[u8]) -> Option<f32> {
        let depth = frame.depth.unwrap_or(self.depth);
        let mut bits = Bits::at(bytes, frame.body);
        self.channels.resize_with(frame.channels, Vec::new);
        for (at, channel) in self.channels.iter_mut().enumerate() {
            channel.resize(frame.lasting, 0);
            let is_difference = match frame.pair {
                Pair::Apart => false,
                Pair::DifferenceAndRight => at == 0,
                Pair::LeftAndDifference | Pair::MiddleAndDifference => at == 1,
            };
            samples::read(
                &mut bits,
                depth as usize + usize::from(is_difference),
                channel,
            )?;
        }
        if let [first, second] = &mut self.channels[..] {
            set_apart(frame.pair, first, second);
        }
        Some(32_768.0 / (1u32 << (depth - 1)) as f32)
    }
}

impl Reader for Decoder {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let frame = Frame::read(sample);
        let whole = frame.filter(|_| is_intact(sample));
        match whole.and_then(|frame| self.read_frame(&frame, sample)) {
            Some(loudness) => {
                mix(
                    &self.channels,
                    (ROOMS[self.channels.len() - 1], loudness),
                    sound,
                );
            }
            None => {
                let lasting = frame.map_or(self.lasting, |frame| frame.lasting);
                sound.resize(sound.len() + 2 * lasting, 0.0);
            }
        }
    }
}

// The left and the right out of two channels that are held together.
fn set_apart(pair: Pair, first: &mut [i32], second: &mut [i32]) {
    let both = first.iter_mut().zip(second);
    match pair {
        Pair::Apart => {}
        Pair::LeftAndDifference => both.for_each(|(left, other)| *other = *left - *other),
        Pair::DifferenceAndRight => both.for_each(|(other, right)| *other += *right),
        Pair::MiddleAndDifference => both.for_each(|(middle, other)| {
            let twice = *middle << 1 | *other & 1;
            (*middle, *other) = ((twice + *other) >> 1, (twice - *other) >> 1);
        }),
    }
}

#[cfg(test)]
mod tests;
