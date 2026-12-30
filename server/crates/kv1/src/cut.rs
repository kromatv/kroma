use std::io;

use kv1_sound::{Converter, Frames};

use crate::film::Film;
use crate::piece::{Heard, Piece, ROOM_FOR_HEADS};
use crate::source::Span;
use crate::track::{Key, PICTURE};
use crate::wanted::Made;

// How many samples a converter reads before what it makes is what it would have
// made from the beginning of the film on. DTS sound takes the longest.
const WARM: u32 = 12_288;

/// The end of a track of sound in a piece, for the next one to be made without
/// a seam between them.
pub(crate) struct Tail {
    from: u64,
    blocks: Vec<Vec<u8>>,
}

impl Film {
    /// The film from its picture number `first` on, cut at pictures it can be
    /// taken up at, `seconds` or a little more apart.
    pub(crate) fn spans(&self, first: usize, seconds: i64) -> Vec<Span> {
        let apart = seconds * i64::from(self.picture().scale);
        let mut cuts: Vec<Key> = Vec::new();
        for key in self.keys().get(first..).unwrap_or_default() {
            if cuts.last().is_none_or(|last| key.time - last.time >= apart) {
                cuts.push(*key);
            }
        }
        let from = cuts.iter().enumerate();
        let from = from.map(|(index, key)| (index > 0 || first > 0).then_some(*key));
        let until = cuts.iter().skip(1).copied().map(Some).chain([None]);
        from.zip(until)
            .map(|(from, until)| Span { from, until })
            .collect()
    }

    /// How long a part is for one who goes through all of the film, for what is held
    /// of it at once to stay small.
    pub(crate) fn seconds_of_a_part(&self) -> i64 {
        seconds_of_a_part(self.size(), self.milliseconds(self.end()))
    }

    pub(crate) fn milliseconds(&self, time: i64) -> u64 {
        time.max(0) as u64 * 1000 / u64::from(self.picture().scale)
    }

    /// The piece of film `span` is, its sound as the file has it.
    pub(crate) fn piece(&self, span: Span) -> io::Result<Piece> {
        let mut read = vec![0; ROOM_FOR_HEADS];
        let mut samples = self.read(span, &mut read)?;
        let sound = |of: usize| self.sounds().get(of.checked_sub(PICTURE + 1)?);
        samples.retain(|sample| {
            sound(sample.of).is_none_or(|sound| sound.place(sample.time).is_some())
        });
        let next = span.until.map(|until| self.shown(until));
        let mut piece = Piece::new(read, &samples, (next, self.wait()));
        piece
            .sounds
            .resize_with(self.sounds().len(), Heard::default);
        for (of, (sound, heard)) in (PICTURE + 1..).zip(self.sounds().iter().zip(&mut piece.sounds))
        {
            let times = samples
                .iter()
                .filter(|sample| sample.of == of)
                .map(|sample| sample.time);
            heard.from = sound.from(times).unwrap_or(0);
            heard.step = sound.step();
        }
        Ok(piece)
    }
}

impl Piece {
    /// The end of what the file has of `sound`.
    pub(crate) fn tail(&self, sound: Made<'_>) -> Option<Tail> {
        let heard = self.sounds.get(sound.nth)?;
        let warm = WARM.div_ceil(sound.block()) as usize;
        let before = heard.places.len().saturating_sub(warm);
        let last = heard.places.get(before..).filter(|last| !last.is_empty())?;
        Some(Tail {
            from: heard.from + before as u64 * u64::from(sound.block()),
            blocks: last
                .iter()
                .filter_map(|place| self.read.get(place.clone()))
                .map(<[u8]>::to_vec)
                .collect(),
        })
    }

    /// Makes the sound number `nth` with `converter`, all of it where the film
    /// `ends` with the piece.
    pub(crate) fn convert(&mut self, (nth, ends): (usize, bool), converter: &mut Converter) {
        let heard = &mut self.sounds[nth];
        let blocks = heard
            .places
            .iter()
            .filter_map(|place| self.read.get(place.clone()));
        let mut frames = converter.convert(blocks);
        if ends {
            let last = converter.finish();
            frames.sizes.extend(last.sizes);
            frames.bytes.extend(last.bytes);
        }
        *heard = Heard::made(frames, heard.step);
    }
}

impl Tail {
    /// A converter that goes on from here.
    pub(crate) fn converter(&self, sound: Made<'_>) -> Converter {
        let mut converter = sound.converter(self.from);
        converter.convert(self.blocks.iter().map(Vec::as_slice));
        converter
    }
}

impl Heard {
    fn made(frames: Frames, step: u32) -> Self {
        let mut at = 0;
        let places = frames.sizes.iter().map(|size| {
            let from = at;
            at += *size as usize;
            from..at
        });
        Self {
            from: frames.from,
            step,
            places: places.collect(),
            made: Some(frames.bytes),
        }
    }
}

fn seconds_of_a_part(bytes: u64, lasting: u64) -> i64 {
    const BYTES: u64 = 4 << 20;
    const SECONDS: (u64, u64) = (1, 8);
    let a_second = (bytes.saturating_mul(1000) / lasting.max(1)).max(1);
    (BYTES / a_second).clamp(SECONDS.0, SECONDS.1) as i64
}

#[cfg(test)]
mod tests {
    use super::seconds_of_a_part;

    #[test]
    fn a_part_is_four_megabytes_but_from_one_second_to_eight() {
        const MIB: u64 = 1 << 20;
        const MINUTE: u64 = 60_000;

        assert_eq!(seconds_of_a_part(60 * MIB, MINUTE), 4);
        assert_eq!(seconds_of_a_part(120 * MIB, MINUTE), 2);
        assert_eq!(seconds_of_a_part(600 * MIB, MINUTE), 1);
        assert_eq!(seconds_of_a_part(6 * MIB, MINUTE), 8);
        assert_eq!(seconds_of_a_part(0, 0), 8);
        assert_eq!(seconds_of_a_part(MIB, 0), 1);
    }
}
