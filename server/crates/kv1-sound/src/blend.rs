use std::f32::consts::FRAC_PI_2;
use std::ops::Range;

use crate::coding::{Coding, Frames};
use crate::hearing::Hearing;
use crate::making::Making;
use crate::stream::Stream;

/// Passages of a track heard one after the other, made into another form as they are
/// read. Each comes in softly, and goes on under the beginning of the next.
pub struct Blend {
    stream: Stream,
    making: Making,
    coding: Coding,
    passage: Passage,
    /// Whether some of it was heard.
    is_begun: bool,
    hearing: Hearing,
    /// The sample the next one that is mixed is.
    at: u64,
    /// What was read of the passage from there on, and how much of what is read next
    /// comes before.
    heard: Vec<f32>,
    early: usize,
    /// What is still heard of the passage before.
    under: Vec<f32>,
}

/// When a passage is heard, in samples of what is made.
#[derive(Clone, Debug, Default, PartialEq, Eq)]
pub struct Passage {
    /// Its first sample, and the first after it.
    pub heard: Range<u64>,
    /// Whether nothing comes after it.
    pub is_last: bool,
}

/// How many seconds a passage takes to come in, to go out under the next one and to go
/// out where there is none.
const COMES_IN: f32 = 0.25;
const GOES_ON: f32 = 0.7;
const GOES_OUT: f32 = 1.0;
/// How many seconds are missing at least where the sound of a passage stops for a while.
const UNEVEN: f32 = 0.05;

impl Blend {
    /// How many seconds of a passage are heard after its end.
    pub const LINGERS: f64 = GOES_ON as f64;

    /// `at` is the first sample it is made from.
    pub fn new(stream: &Stream, making: impl Into<Making>, at: u64) -> Self {
        let making = making.into();
        Self {
            coding: Coding::new((making, stream.rate()), (0, at)),
            hearing: Hearing::new(stream, making),
            stream: stream.clone(),
            making,
            passage: Passage::default(),
            is_begun: false,
            at,
            heard: Vec::new(),
            early: 0,
            under: Vec::new(),
        }
    }

    /// The frames that `blocks`, the next ones of `passage`, are enough for. The first
    /// begins on the sample `at`, which may be before the passage does. Without any,
    /// nothing is heard before `at`.
    pub fn hear<'a>(
        &mut self,
        passage: &Passage,
        (at, blocks): (i64, impl Iterator<Item = &'a [u8]>),
    ) -> Frames {
        if self.passage != *passage {
            self.turn_to(passage);
        }
        self.go_to(at);
        for block in blocks {
            self.hearing.hear(block, &mut self.heard);
        }
        let early = self.early.min(self.heard.len());
        self.heard.drain(..early);
        self.early -= early;
        self.mix((self.heard.len() / self.channels()) as u64);
        self.coding.frames()
    }

    /// The frames up to the end of the passage. What was read of it past that end goes
    /// on under what is heard next.
    pub fn end(&mut self) -> Frames {
        self.mix(u64::MAX);
        let mut lingers = std::mem::take(&mut self.heard);
        lingers.truncate(self.samples(GOES_ON) * self.channels());
        let all = self.samples(GOES_ON) as f32;
        fade(&mut lingers, self.channels(), |at| 1.0 - at as f32 / all);
        self.under = lingers;
        let mut frames = self.coding.frames();
        if self.passage.is_last {
            frames = frames.and(self.coding.finish());
            frames.end_by(self.passage.heard.end, self.making.form.step());
        }
        frames
    }

    fn turn_to(&mut self, passage: &Passage) {
        self.passage = passage.clone();
        self.is_begun = false;
        self.hearing = Hearing::new(&self.stream, self.making);
        self.early = 0;
    }

    // Has what is read next heard at the sample `at`, once all that was read is mixed. A
    // track that goes on is told so within a few samples, by the clock of its file. One
    // whose clock jumps may say hours, of which only the passage is waited for.
    fn go_to(&mut self, at: i64) {
        let channels = self.channels();
        let lingers = self.passage.heard.end + self.samples(GOES_ON) as u64;
        let late = at.min(lingers as i64) - self.at as i64;
        let missing = late + (self.early / channels) as i64;
        if self.is_begun && missing < self.samples(UNEVEN) as i64 {
            return;
        }
        self.is_begun = true;
        self.early = (-late).max(0) as usize * channels;
        self.heard = vec![0.0; late.max(0) as usize * channels];
    }

    // Has the next `count` samples coded, or those that are left of the passage.
    fn mix(&mut self, count: u64) {
        let Passage { heard, is_last } = self.passage.clone();
        let count = count.min(heard.end.saturating_sub(self.at)) as usize;
        let channels = self.channels();
        let mut sound: Vec<f32> = self
            .heard
            .drain(..(count * channels).min(self.heard.len()))
            .collect();
        sound.resize(count * channels, 0.0);
        let comes_in = self.samples(COMES_IN) as f32;
        let since = self.at.saturating_sub(heard.start);
        fade(&mut sound, channels, |at| {
            (since + at as u64) as f32 / comes_in
        });
        if is_last {
            let goes_out = self.samples(GOES_OUT) as f32;
            let left = heard.end - self.at;
            fade(&mut sound, channels, |at| {
                (left - at as u64) as f32 / goes_out
            });
        }
        let under = self.under.len().min(sound.len());
        let under = self.under.drain(..under);
        sound
            .iter_mut()
            .zip(under)
            .for_each(|(sample, under)| *sample += under);
        self.coding.heard.extend(sound);
        self.at += count as u64;
    }

    fn samples(&self, seconds: f32) -> usize {
        (seconds * self.stream.rate() as f32) as usize
    }

    fn channels(&self) -> usize {
        self.making.form.channels()
    }
}

// Makes each sample as loud as `way` says it has come, from 0 for not at all to 1.
fn fade(sound: &mut [f32], channels: usize, way: impl Fn(usize) -> f32) {
    for (at, samples) in sound.chunks_exact_mut(channels).enumerate() {
        let gain = (way(at).clamp(0.0, 1.0) * FRAC_PI_2).sin();
        samples.iter_mut().for_each(|sample| *sample *= gain);
    }
}

#[cfg(test)]
mod tests;
