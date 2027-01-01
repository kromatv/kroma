//! The high notes of HE-AAC (SBR), which are told in a few words and made from the low
//! ones, as ISO/IEC 14496-3 tells it.

mod bands;
mod fitted;
mod grid;
mod head;
mod hiss;
mod joined;
mod raised;
mod side;
mod slot;
mod split;
mod tables;
mod telling;
mod told;

use crate::bits::Bits;
use crate::room::Gain;
pub(super) use head::Head;
use joined::{Before, Joined};
use side::Side;
use slot::{SLOTS, Slot};
use split::Split;
use telling::Telling;
use told::Told;

/// What makes the high notes of a track, and plays all of it for so many speakers.
pub(super) struct Highs<const SPEAKERS: usize> {
    split: Split,
    joined: Joined,
    /// Of each channel. That of an element is the one of its first.
    tellings: Vec<Telling>,
    told: Vec<Option<Told>>,
    /// None for one in which nothing is heard.
    sides: Vec<Option<Side>>,
    speakers: [Before; SPEAKERS],
}

/// The first channel of an element, and how many it has.
pub(super) type Channels = (usize, usize);

impl<const SPEAKERS: usize> Highs<SPEAKERS> {
    /// `heads` are what each channel goes by at first, and `rate` how many samples a second
    /// there are with the high notes.
    pub(super) fn new(rate: u32, heads: &[Option<Head>]) -> Self {
        Self {
            split: Split::new(),
            joined: Joined::new(),
            tellings: heads.iter().map(|head| Telling::of(rate, *head)).collect(),
            told: heads.iter().map(|_| None).collect(),
            sides: heads.iter().map(|_| None).collect(),
            speakers: std::array::from_fn(|_| Before::default()),
        }
    }

    /// What each channel goes by.
    pub(super) fn heads(&self) -> Vec<Option<Head>> {
        let each = self.tellings.iter();
        each.map(|telling| telling.by().map(|(head, _)| *head))
            .collect()
    }

    /// Forgets what the frame told so far.
    pub(super) fn begin(&mut self) {
        self.told.fill_with(|| None);
    }

    /// Reads what comes after an element in the `bytes` that are left to fill, if it is high
    /// notes. `None` where they are damaged or not read here.
    pub(super) fn read(
        &mut self,
        bits: &mut Bits<'_>,
        (first, count): Channels,
        bytes: usize,
    ) -> Option<()> {
        const CHECKED: u32 = 14;
        const CHECK: usize = 10;
        let until = bits.passed() + 8 * bytes;
        match bits.take(4) {
            13 => {}
            CHECKED => bits.skip(CHECK),
            _ => return Some(()),
        }
        let heard = self.tellings[first].read(bits, (count, until))?;
        if heard.begins {
            let sides = self.sides[first..].iter_mut().take(count);
            sides.flatten().for_each(Side::begin);
        }
        let told = heard.told.into_iter().map(Some);
        self.told[first..]
            .iter_mut()
            .zip(told)
            .for_each(|(at, told)| *at = told);
        Some(())
    }

    /// Adds what is heard to `sound`, where `low` are the low notes of each channel, none at
    /// all for a silent one.
    pub(super) fn play(&mut self, low: &[Vec<f32>], gains: &[Gain<SPEAKERS>], sound: &mut [f32]) {
        for (at, samples) in low.iter().enumerate() {
            if gains[at] != [0.0; SPEAKERS] {
                self.hear(at, samples);
            }
        }
        let is_used = |speaker: &usize| gains.iter().any(|gain| gain[*speaker] != 0.0);
        for speaker in (0..SPEAKERS).filter(is_used) {
            let mut slots = vec![Slot::SILENT; SLOTS];
            for (side, gain) in self.sides.iter().zip(gains) {
                if let Some(side) = side.as_ref().filter(|_| gain[speaker] != 0.0) {
                    side.add(gain[speaker], &mut slots);
                }
            }
            let samples = self.joined.sound(&slots, &mut self.speakers[speaker]);
            let places = sound.iter_mut().skip(speaker).step_by(SPEAKERS);
            places
                .zip(samples)
                .for_each(|(place, sample)| *place += sample);
        }
    }

    fn hear(&mut self, channel: usize, samples: &[f32]) {
        if samples.is_empty() {
            self.sides[channel] = None;
            return;
        }
        let first = (0..=channel).rev().find_map(|at| {
            let telling = self.tellings.get(at)?;
            telling.by()
        });
        let told = self.told[channel].as_ref().zip(first);
        self.sides[channel]
            .get_or_insert_default()
            .hear(samples, told, &mut self.split);
    }
}

#[cfg(test)]
mod testing;
#[cfg(test)]
mod tests;
