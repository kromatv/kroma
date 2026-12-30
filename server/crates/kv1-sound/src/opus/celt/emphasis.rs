use std::array::from_fn;

const TOGETHER: usize = 8;

// How much of a sample is heard in each of those after it.
const FADING: [f32; TOGETHER] = {
    let mut fading = [0.850_006_1; TOGETHER];
    let mut at = 1;
    while at < TOGETHER {
        fading[at] *= fading[at - 1];
        at += 1;
    }
    fading
};
/// No sound is louder than this, but for what is damaged.
const MOST: f32 = 4.0 * 32_768.0;
/// Less than this is no sound any more. Below 1e-38 a processor takes a hundred
/// times longer over each number.
const NOTHING: f32 = 1e-20;

type Samples = [f32; TOGETHER];

/// Makes the high sounds of a channel, which were made louder to be packed, as loud
/// as they were.
#[derive(Default)]
pub(super) struct Emphasis {
    last: f32,
}

impl Emphasis {
    /// Gives `sound` the `samples`, a multiple of eight.
    pub(super) fn take_away(&mut self, samples: &[f32], sound: &mut Vec<f32>) {
        for samples in samples.as_chunks().0 {
            let by_twos = with_before::<1>(*samples);
            let by_fours = with_before::<2>(by_twos);
            let all = with_before::<4>(by_fours);
            let heard: Samples =
                from_fn(|at| (all[at] + FADING[at] * self.last).clamp(-MOST, MOST));
            sound.extend_from_slice(&heard);
            let last = heard[TOGETHER - 1];
            self.last = if last.abs() < NOTHING { 0.0 } else { last };
        }
    }
}

// Adds to each sample what is left of the one `BEFORE` it.
#[inline(always)]
fn with_before<const BEFORE: usize>(samples: Samples) -> Samples {
    let before: Samples = from_fn(|at| {
        if at < BEFORE {
            0.0
        } else {
            samples[at - BEFORE]
        }
    });
    from_fn(|at| samples[at] + FADING[BEFORE - 1] * before[at])
}

#[cfg(test)]
mod tests;
