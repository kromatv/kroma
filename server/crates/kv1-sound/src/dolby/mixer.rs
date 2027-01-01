use std::f64::consts::PI;

use super::blocks::Halved;
use super::channel::{BASS, COUNT, Channel, LINES};
use super::frame::Frame;
use crate::room::{Gain, Place, STEREO};
use crate::transform::Cosine;

const HALF: usize = LINES / 2;
const LOUDEST: f32 = 32_768.0;
/// The channel of the second language, where there are two.
const SECOND: usize = 2;

/// Turns the lines of all channels into sound for each speaker. They are mixed
/// before they are turned, so that six channels cost no more than two where only
/// two are heard.
pub(super) struct Mixer<const SPEAKERS: usize> {
    whole: Cosine,
    half: Cosine,
    slope: [f32; LINES],
    /// What each speaker still sounds like after its last block.
    fading: [[f32; LINES]; SPEAKERS],
}

/// The lines of one speaker, those in one piece and those in two halves.
struct Mixed {
    whole: [f32; LINES],
    halves: [f32; LINES],
    has_whole: bool,
    has_halves: bool,
}

impl<const SPEAKERS: usize> Mixer<SPEAKERS> {
    pub(super) fn new() -> Self {
        Self {
            whole: Cosine::new(LINES),
            half: Cosine::new(HALF),
            slope: slope(),
            fading: [[0.0; LINES]; SPEAKERS],
        }
    }

    /// Adds `blocks` of silence to `sound`.
    pub(super) fn silence(&mut self, blocks: usize, sound: &mut Vec<f32>) {
        sound.resize(sound.len() + blocks * SPEAKERS * LINES, 0.0);
        self.fading = [[0.0; LINES]; SPEAKERS];
    }

    /// Adds a block to `sound`, a sample for each speaker after another.
    #[inline(always)]
    pub(super) fn mix(
        &mut self,
        (frame, channels): (&Frame, &[Channel]),
        (is_halved, loudness): (&Halved, [f32; 2]),
        sound: &mut Vec<f32>,
    ) {
        let gains = gains::<SPEAKERS>(frame);
        let mut speakers = [[0.0; LINES]; SPEAKERS];
        for (speaker, samples) in speakers.iter_mut().enumerate() {
            let mut mixed = Mixed::SILENT;
            for channel in frame.coded(false) {
                let program = usize::from(frame.layout == 0 && channel == SECOND);
                let gain = gains[channel][speaker] * loudness[program];
                mixed.add(&channels[channel].lines, gain, is_halved[channel]);
            }
            let block = mixed.sound(&mut self.whole, &mut self.half);
            overlap(&self.slope, &block, (&mut self.fading[speaker], samples));
        }
        let from = sound.len();
        sound.resize(from + SPEAKERS * LINES, 0.0);
        let (all, _) = sound[from..].as_chunks_mut::<SPEAKERS>();
        for (at, all) in all.iter_mut().enumerate() {
            *all = std::array::from_fn(|speaker| speakers[speaker][at]);
        }
    }
}

// The block that fades in over the one before, and what is left of it for the
// next.
#[inline(always)]
fn overlap(
    slope: &[f32; LINES],
    block: &[f32; 2 * LINES],
    (fading, samples): (&mut [f32; LINES], &mut [f32; LINES]),
) {
    let (now, later) = block.split_at(LINES);
    for at in 0..LINES {
        samples[at] = (now[at] * slope[at] + fading[at]) * LOUDEST;
        fading[at] = later[at] * slope[LINES - 1 - at];
    }
}

impl Mixed {
    const SILENT: Self = Self {
        whole: [0.0; LINES],
        halves: [0.0; LINES],
        has_whole: false,
        has_halves: false,
    };
    #[inline(always)]
    fn add(&mut self, lines: &[f32; LINES], gain: f32, is_halved: bool) {
        if gain == 0.0 {
            return;
        }
        let (mixed, is_there) = if is_halved {
            (&mut self.halves, &mut self.has_halves)
        } else {
            (&mut self.whole, &mut self.has_whole)
        };
        *is_there = true;
        mixed
            .iter_mut()
            .zip(lines)
            .for_each(|(mixed, line)| *mixed += line * gain);
    }

    // Twice as many samples as lines, the second half of which overlaps with the
    // next block.
    #[inline(always)]
    fn sound(&self, whole: &mut Cosine, half: &mut Cosine) -> [f32; 2 * LINES] {
        let mut sound = [0f32; 2 * LINES];
        if self.has_whole {
            let mut turned = [0f32; LINES];
            whole.turn(&self.whole, &mut turned);
            for at in 0..HALF {
                sound[at] = -turned[HALF + at];
                sound[HALF + at] = turned[LINES - 1 - at];
                sound[LINES + at] = turned[HALF - 1 - at];
                sound[LINES + HALF + at] = turned[at];
            }
        }
        if self.has_halves {
            let (first, second) = halves(&self.halves, half);
            for at in 0..HALF {
                sound[at] -= first[at];
                sound[HALF + at] += first[HALF - 1 - at];
                sound[LINES + at] += second[HALF - 1 - at];
                sound[LINES + HALF + at] += second[at];
            }
        }
        sound
    }
}

// The lines of the two halves come in turn.
fn halves(lines: &[f32; LINES], half: &mut Cosine) -> ([f32; HALF], [f32; HALF]) {
    let mut turned = |first: usize| {
        let mut lines = lines.iter().skip(first).step_by(2);
        let lines: [f32; HALF] = std::array::from_fn(|_| lines.next().copied().unwrap_or(0.0));
        let mut sound = [0f32; HALF];
        half.turn(&lines, &mut sound);
        sound
    };
    (turned(0), turned(1))
}

// Where the channels of a layout are heard, but for the bass.
fn places(layout: u32) -> &'static [Place] {
    use Place::{AroundLeft, AroundRight, Behind, Left, Middle, Right};
    match layout {
        0 | 2 => &[Left, Right],
        1 => &[Middle],
        3 => &[Left, Middle, Right],
        4 => &[Left, Right, Behind],
        5 => &[Left, Middle, Right, Behind],
        6 => &[Left, Right, AroundLeft, AroundRight],
        _ => &[Left, Middle, Right, AroundLeft, AroundRight],
    }
}

// How loud each channel is on each speaker.
fn gains<const SPEAKERS: usize>(frame: &Frame) -> [Gain<SPEAKERS>; COUNT] {
    let mut gains = [[0.0; SPEAKERS]; COUNT];
    for (gain, place) in gains[1..].iter_mut().zip(places(frame.layout)) {
        *gain = place.gain();
        if let Some(told) = told(frame, *place).filter(|_| SPEAKERS <= STEREO) {
            let [left, right] = place.gain::<STEREO>();
            *gain = gain.map(|gain| gain / left.max(right) * told);
        }
    }
    gains[BASS] = Place::Bass.gain();
    gains
}

// How loud a frame says a channel goes into two speakers, where it says.
fn told(frame: &Frame, place: Place) -> Option<f32> {
    let around = frame.mix.around();
    match place {
        Place::Middle if frame.layout > 1 => Some(frame.mix.center()),
        Place::AroundLeft | Place::AroundRight => Some(around),
        Place::Behind => Some(around * std::f32::consts::FRAC_1_SQRT_2),
        _ => None,
    }
}

// The rising half of the window blocks overlap with, made of a Kaiser window.
pub(super) fn slope() -> [f32; LINES] {
    const SHARPNESS: f64 = 5.0;
    let across = |at: usize| 2.0 * at as f64 / LINES as f64 - 1.0;
    let kaiser = |at: usize| bessel(PI * SHARPNESS * (1.0 - across(at).powi(2)).max(0.0).sqrt());
    let window: Vec<f64> = (0..=LINES).map(kaiser).collect();
    let all: f64 = window.iter().sum();
    let mut sum = 0.0;
    std::array::from_fn(|at| {
        sum += window[at];
        (sum / all).sqrt() as f32
    })
}

// The modified Bessel function of the first kind, of order zero.
fn bessel(x: f64) -> f64 {
    let terms = (1..60).scan(1.0, |term, k| {
        *term *= (x / 2.0 / f64::from(k)).powi(2);
        Some(*term)
    });
    terms.fold(1.0, |sum, term| sum + term)
}

#[cfg(test)]
mod tests;
