//! The part of Opus made for voices: pulses, repeated a period later and put
//! through a filter that gives them the outline of a spectrum.

mod book;
mod counts;
mod echo;
mod filter;
mod fixed;
mod frame;
mod outline;
mod pulses;
mod raiser;
mod sides;
mod tables;
mod voice;

use frame::{Beside, Telling};
use raiser::Raiser;
use sides::{Sides, has_no_side, read_shares};
use tables::COPIES;
use voice::Voice;

use super::range::Packed;

const LONGEST: usize = 320;
const SILENCE: [i32; LONGEST] = [0; LONGEST];

/// How the speech of a packet is told.
#[derive(Clone, Copy)]
pub(super) struct Asked {
    pub(super) channels: usize,
    /// In thousands of samples a second: 8, 12 or 16.
    pub(super) rate: usize,
    /// How many parts of 5 ms it has: 2, or 4 for each of its frames.
    pub(super) parts: usize,
}

impl Asked {
    fn frames(&self) -> usize {
        self.parts.div_ceil(4)
    }

    fn telling(&self, is_quiet: bool, beside: Beside) -> Telling {
        Telling {
            rate: self.rate,
            parts: self.parts.min(4),
            is_quiet,
            beside,
        }
    }
}

/// Which frames of a channel are heard, and which of them are told again from
/// the packet before.
#[derive(Clone, Copy, Default)]
struct Heard {
    frames: [bool; 3],
    again: [bool; 3],
}

impl Heard {
    fn read(packed: &mut Packed, asked: Asked) -> [Self; 2] {
        let count = asked.frames();
        let mut both = [Self::default(); 2];
        let mut has_any = [false; 2];
        for (heard, has_any) in both.iter_mut().zip(&mut has_any).take(asked.channels) {
            for is_heard in &mut heard.frames[..count] {
                *is_heard = packed.bit(1);
            }
            *has_any = packed.bit(1);
        }
        for (heard, _) in both.iter_mut().zip(has_any).filter(|(_, has_any)| *has_any) {
            let which = match count {
                1 => 1,
                _ => packed.one_of(COPIES[count - 2], 8) + 1,
            };
            heard.again = std::array::from_fn(|frame| which >> frame & 1 == 1);
        }
        both
    }
}

/// Reads the speech of one stream, and gives it at 48 kHz.
pub(super) struct Speech {
    voices: [Voice; 2],
    sides: Sides,
    raisers: [Raiser; 2],
    rate: usize,
    /// How many channels the last packet had.
    channels: usize,
    had_side: bool,
}

impl Speech {
    pub(super) fn new() -> Self {
        Self {
            voices: [Voice::new(), Voice::new()],
            sides: Sides::default(),
            raisers: [Raiser::new(16), Raiser::new(16)],
            rate: 0,
            channels: 0,
            had_side: true,
        }
    }

    /// Reads what a packet says, and gives each channel of `sound` its samples,
    /// which are as loud as 32768.
    pub(super) fn read(&mut self, packed: &mut Packed, asked: Asked, sound: &mut [Vec<f32>]) {
        let leaves_side = self.channels == 2 && asked.channels == 1 && self.rate == asked.rate;
        self.go_over(asked);
        let heard = Heard::read(packed, asked);
        for frame in 0..asked.frames() {
            self.skip_again(packed, (asked, frame), &heard);
        }
        for frame in 0..asked.frames() {
            let made = self.read_frame(packed, (asked, frame), &heard);
            let has_right = asked.channels == 2 || leaves_side && frame == 0;
            self.raise(made, has_right, sound);
        }
    }

    /// Forgets how loud the last frame was, after one that is lost.
    pub(super) fn lose(&mut self) {
        self.voices.iter_mut().for_each(Voice::lose);
    }

    fn go_over(&mut self, asked: Asked) {
        if self.rate != asked.rate {
            self.raisers = [Raiser::new(asked.rate), Raiser::new(asked.rate)];
        }
        if asked.channels > self.channels {
            self.voices[1] = Voice::new();
            self.sides.forget();
            self.raisers[1] = self.raisers[0].clone();
        }
        for voice in &mut self.voices[..asked.channels] {
            voice.goes_at(asked.rate);
        }
        self.rate = asked.rate;
        self.channels = asked.channels;
    }

    // Goes past what is told again of a frame of the packet before.
    fn skip_again(
        &mut self,
        packed: &mut Packed,
        (asked, frame): (Asked, usize),
        heard: &[Heard; 2],
    ) {
        for channel in 0..asked.channels {
            let again = &heard[channel].again;
            if !again[frame] {
                continue;
            }
            if asked.channels == 2 && channel == 0 {
                read_shares(packed);
                let _ = !heard[1].again[frame] && has_no_side(packed);
            }
            let is_after_one = frame.checked_sub(1).is_some_and(|before| again[before]);
            let beside = [Beside::Nothing, Beside::Last][usize::from(is_after_one)];
            self.voices[channel].skip(packed, &asked.telling(false, beside));
        }
    }

    fn read_frame(
        &mut self,
        packed: &mut Packed,
        (asked, frame): (Asked, usize),
        heard: &[Heard; 2],
    ) -> [Vec<i32>; 2] {
        let has_two = asked.channels == 2;
        let shares = if has_two { read_shares(packed) } else { [0; 2] };
        let has_side = has_two && (heard[1].frames[frame] || !has_no_side(packed));
        let telling = |channel: usize, is_after_one: bool| {
            let is_quiet = !heard[channel].frames[frame];
            asked.telling(is_quiet, Beside::of(frame, is_after_one))
        };
        let [first, second] = &mut self.voices;
        let middle = first.read(packed, &telling(0, true));
        let side = if has_side {
            second.go_on(self.had_side);
            second.read(packed, &telling(1, self.had_side))
        } else {
            &SILENCE[..middle.len()]
        };
        self.had_side = has_side || !has_two;
        match has_two {
            true => self.sides.part((shares, asked.rate), [middle, side]),
            false => [self.sides.middle(middle), Vec::new()],
        }
    }

    fn raise(&mut self, [left, right]: [Vec<i32>; 2], has_right: bool, sound: &mut [Vec<f32>]) {
        let [first, second] = &mut self.raisers;
        first.raise(&left, &mut sound[0]);
        let [first, other] = sound else { return };
        if has_right {
            let right = if right.is_empty() { &left } else { &right };
            second.raise(right, other);
        } else {
            other.extend_from_slice(&first[other.len()..]);
        }
    }
}

#[cfg(test)]
mod tests;
