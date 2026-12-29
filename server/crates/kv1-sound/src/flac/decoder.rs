use super::frame::{Frame, Pair};
use super::samples;
use super::stream::Stream;
use crate::bits::Bits;
use crate::check::is_intact;
use crate::reader::Reader;
use crate::room::Place::{
    AroundLeft, AroundRight, Bass, Behind, FarLeft, FarRight, Left, Middle, Right,
};
use crate::room::{Place, mix};

// What a channel of a frame is, by how many there are.
const ROOMS: [&[Place]; 8] = [
    &[Middle],
    &[Left, Right],
    &[Left, Right, Middle],
    &[Left, Right, AroundLeft, AroundRight],
    &[Left, Right, Middle, AroundLeft, AroundRight],
    &[Left, Right, Middle, Bass, AroundLeft, AroundRight],
    &[Left, Right, Middle, Bass, Behind, AroundLeft, AroundRight],
    &[
        Left,
        Right,
        Middle,
        Bass,
        FarLeft,
        FarRight,
        AroundLeft,
        AroundRight,
    ],
];

/// FLAC sound read for so many speakers.
pub(crate) struct Decoder<const SPEAKERS: usize> {
    /// What the stream says of its frames.
    depth: u32,
    lasting: usize,
    channels: Vec<Vec<i32>>,
}

impl<const SPEAKERS: usize> Decoder<SPEAKERS> {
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

impl<const SPEAKERS: usize> Reader for Decoder<SPEAKERS> {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        let frame = Frame::read(sample);
        let whole = frame.filter(|_| is_intact(sample));
        match whole.and_then(|frame| self.read_frame(&frame, sample)) {
            Some(loudness) => {
                let places = ROOMS[self.channels.len() - 1].iter();
                let gains: Vec<_> = places.map(|place| place.gain::<SPEAKERS>()).collect();
                mix(&self.channels, (&gains, loudness), sound);
            }
            None => {
                let lasting = frame.map_or(self.lasting, |frame| frame.lasting);
                sound.resize(sound.len() + SPEAKERS * lasting, 0.0);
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
