use super::slot::{BANDS, SLOTS, Slot};
use super::split::tap;
use crate::transform::Cosine;

const PARTS: usize = 10;

type Turned = [f32; 2 * BANDS];

/// Makes samples of all the bands.
pub(super) struct Joined {
    cosine: Cosine,
    filter: [[f32; BANDS]; PARTS],
}

/// The slots the next frame is still heard over.
pub(super) struct Before(Vec<Turned>);

impl Default for Before {
    fn default() -> Self {
        Self(vec![[0.0; 2 * BANDS]; PARTS - 1])
    }
}

impl Joined {
    pub(super) fn new() -> Self {
        let tap = |part: usize, at: usize| tap(part * BANDS + at);
        Self {
            cosine: Cosine::new(BANDS),
            filter: std::array::from_fn(|part| std::array::from_fn(|at| tap(part, at))),
        }
    }

    /// The samples of `slots`, a frame of them.
    pub(super) fn sound(&mut self, slots: &[Slot], before: &mut Before) -> Vec<f32> {
        let turned = &mut before.0;
        turned.extend(slots.iter().map(|slot| self.turned(slot)));
        let mut sound = vec![0.0; BANDS * slots.len()];
        let made = sound.as_chunks_mut::<BANDS>().0.iter_mut();
        for (samples, turned) in made.zip(turned.windows(PARTS)) {
            self.heard(turned, samples);
        }
        turned.drain(..SLOTS.min(slots.len()));
        sound
    }

    // The samples of one slot, out of those before it and its own, which comes last.
    fn heard(&self, turned: &[Turned], samples: &mut [f32; BANDS]) {
        let parts = turned.iter().rev().enumerate();
        for ((nth, turned), filter) in parts.zip(&self.filter) {
            let half = &turned[nth % 2 * BANDS..][..BANDS];
            for (sample, (part, tap)) in samples.iter_mut().zip(half.iter().zip(filter)) {
                *sample += part * tap;
            }
        }
    }

    fn turned(&mut self, slot: &Slot) -> Turned {
        const WHOLE: f32 = 1.0 / (2 * BANDS) as f32;
        let (mut cosines, mut sines) = ([0.0; BANDS], [0.0; BANDS]);
        let mut im = slot.im;
        im.reverse();
        self.cosine.turn(&slot.re, &mut cosines);
        self.cosine.turn(&im, &mut sines);
        sines
            .iter_mut()
            .skip(1)
            .step_by(2)
            .for_each(|sine| *sine = -*sine);
        let mut turned = [0.0; 2 * BANDS];
        let (first, last) = turned.split_at_mut(BANDS);
        for (at, (cosine, sine)) in cosines.into_iter().zip(sines).enumerate() {
            first[at] = (sine - cosine) * WHOLE;
            last[BANDS - 1 - at] = (sine + cosine) * WHOLE;
        }
        turned
    }
}
