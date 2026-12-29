use super::packet::Packet;
use super::stream::{SILENT, Stream};
use super::substream::Substream;
use crate::reader::Reader;
use crate::room::{AROUND_LEFT, AROUND_RIGHT, BASS, BEHIND, CENTER, Gain, LEFT, RIGHT, add};

// What a channel of a track is, by how many there are.
const ROOMS: [&[Gain]; 8] = [
    &[CENTER],
    &[LEFT, RIGHT],
    &[LEFT, CENTER, RIGHT],
    &[LEFT, RIGHT, AROUND_LEFT, AROUND_RIGHT],
    &[LEFT, CENTER, RIGHT, AROUND_LEFT, AROUND_RIGHT],
    &[LEFT, CENTER, RIGHT, AROUND_LEFT, AROUND_RIGHT, BASS],
    &[LEFT, CENTER, RIGHT, AROUND_LEFT, AROUND_RIGHT, BEHIND, BASS],
    &[
        LEFT,
        CENTER,
        RIGHT,
        AROUND_LEFT,
        AROUND_RIGHT,
        AROUND_LEFT,
        AROUND_RIGHT,
        BASS,
    ],
];

/// One stream of a track, and the sound of its last sample.
struct Voice {
    substream: Substream,
    sound: Vec<Vec<f32>>,
    /// How loud each of its channels goes into the left and the right.
    gains: Vec<Gain>,
}

/// Opus sound read into a left and a right channel.
pub(crate) struct Decoder {
    lasting: usize,
    louder: f32,
    voices: Vec<Voice>,
}

impl Decoder {
    pub(crate) fn new(stream: &Stream) -> Self {
        let streams = stream.streams();
        let room = ROOMS[streams.places.len() - 1];
        let voices = (0..streams.count).map(|nth| {
            let first = nth + nth.min(streams.pairs);
            let places = first..=first + u8::from(nth < streams.pairs);
            let heard = |place| {
                let all = room.iter().zip(&streams.places);
                all.filter(move |(_, at)| **at == place && **at != SILENT)
                    .fold(BASS, |sum, (gain, _)| [sum[0] + gain[0], sum[1] + gain[1]])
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

impl Reader for Decoder {
    fn read(&mut self, sample: &[u8], sound: &mut Vec<f32>) {
        for voice in &mut self.voices {
            voice.sound.iter_mut().for_each(Vec::clear);
        }
        self.read_voices(sample);
        let from = sound.len();
        sound.resize(from + 2 * self.lasting, 0.0);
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
