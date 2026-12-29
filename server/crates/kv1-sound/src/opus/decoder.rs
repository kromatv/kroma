use super::packet::Packet;
use super::stream::{SILENT, Stream};
use super::substream::Substream;
use crate::reader::Reader;
use crate::room::Place::{
    AroundLeft, AroundRight, Bass, Behind, FarLeft, FarRight, Left, Middle, Right,
};
use crate::room::{Gain, Place, add};

// What a channel of a track is, by how many there are.
const ROOMS: [&[Place]; 8] = [
    &[Middle],
    &[Left, Right],
    &[Left, Middle, Right],
    &[Left, Right, AroundLeft, AroundRight],
    &[Left, Middle, Right, AroundLeft, AroundRight],
    &[Left, Middle, Right, AroundLeft, AroundRight, Bass],
    &[Left, Middle, Right, AroundLeft, AroundRight, Behind, Bass],
    &[
        Left,
        Middle,
        Right,
        AroundLeft,
        AroundRight,
        FarLeft,
        FarRight,
        Bass,
    ],
];

/// One stream of a track, and the sound of its last sample.
struct Voice<const SPEAKERS: usize> {
    substream: Substream,
    sound: Vec<Vec<f32>>,
    /// How loud each of its channels is on each speaker.
    gains: Vec<Gain<SPEAKERS>>,
}

/// Opus sound read for so many speakers.
pub(crate) struct Decoder<const SPEAKERS: usize> {
    lasting: usize,
    louder: f32,
    voices: Vec<Voice<SPEAKERS>>,
}

impl<const SPEAKERS: usize> Decoder<SPEAKERS> {
    pub(crate) fn new(stream: &Stream) -> Self {
        let streams = stream.streams();
        let room = ROOMS[streams.places.len() - 1];
        let voices = (0..streams.count).map(|nth| {
            let first = nth + nth.min(streams.pairs);
            let places = first..=first + u8::from(nth < streams.pairs);
            let heard = |place| {
                let all = room.iter().zip(&streams.places);
                all.filter(move |(_, at)| **at == place && **at != SILENT)
                    .map(|(place, _)| place.gain())
                    .fold([0.0; SPEAKERS], |sum, gain: Gain<SPEAKERS>| {
                        std::array::from_fn(|speaker| sum[speaker] + gain[speaker])
                    })
            };
            Voice {
                substream: Substream::new(places.clone().count()),
                sound: vec![Vec::new(); places.clone().count()],
                gains: places.map(heard).collect(),
            }
        });
        Self {
            lasting: stream.lasting() as usize,
            louder: stream.louder(),
            voices: voices.collect(),
        }
    }

    // The streams that are there, up to the first that is damaged.
    fn read_voices(&mut self, sample: &[u8]) -> Option<()> {
        let mut rest = sample;
        let last = self.voices.len() - 1;
        for (nth, voice) in self.voices.iter_mut().enumerate() {
            let packet;
            (packet, rest) = Packet::read(rest, nth < last)?;
            voice.substream.read(&packet, &mut voice.sound);
        }
        Some(())
    }
}

impl<const SPEAKERS: usize> Reader for Decoder<SPEAKERS> {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        for voice in &mut self.voices {
            voice.sound.iter_mut().for_each(Vec::clear);
        }
        self.read_voices(sample);
        let from = sound.len();
        sound.resize(from + SPEAKERS * self.lasting, 0.0);
        for voice in &mut self.voices {
            for channel in &mut voice.sound {
                channel.resize(self.lasting, 0.0);
            }
            add(
                &voice.sound,
                (&voice.gains, self.louder),
                &mut sound[from..],
            );
        }
    }
}

#[cfg(test)]
mod tests;
