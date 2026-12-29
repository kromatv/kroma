use super::super::channel::LINES;
use super::super::mixer::slope;
use super::Voice;
use crate::transform::Cosine;

const HALF: usize = LINES / 2;
const LOUDEST: f32 = 32_768.0;

/// Turns sound into the lines a decoder turns back.
pub(super) struct Spectrum {
    cosine: Cosine,
    slope: [f32; LINES],
}

impl Spectrum {
    pub(super) fn new() -> Self {
        Self {
            cosine: Cosine::new(LINES),
            slope: slope(),
        }
    }

    pub(super) fn read(&mut self, voice: &mut Voice) {
        let heard = voice.heard.as_chunks::<LINES>().0;
        for ([before, now], lines) in heard.array_windows().zip(&mut voice.lines) {
            let folded = self.fold(before, now);
            self.cosine.turn(&folded, lines);
        }
    }

    #[inline(always)]
    fn fold(&self, before: &[f32; LINES], now: &[f32; LINES]) -> [f32; LINES] {
        const SCALE: f32 = 1.0 / (2.0 * LINES as f32 * LOUDEST);
        let slope = &self.slope;
        let mut folded = [0f32; LINES];
        for at in 0..HALF {
            let (up, down) = (HALF + at, HALF - 1 - at);
            let far = LINES - 1 - at;
            folded[at] = (now[up] * slope[down] + now[down] * slope[up]) * SCALE;
            folded[up] = (before[far] * slope[far] - before[at] * slope[at]) * SCALE;
        }
        folded
    }
}
