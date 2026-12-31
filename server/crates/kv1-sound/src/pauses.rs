use std::ops::Range;

const RUMBLE: f32 = 0.95;
const SILENCE: f32 = -60.0;
const MUCH_QUIETER: f32 = 18.0;

/// How loud each moment of a stretch of sound is where voices are, in decibels.
pub struct Pauses {
    slots: Vec<f32>,
    usual: f32,
}

impl Pauses {
    /// Of one channel with some 8,000 samples a second, `slot` of them at a time. As
    /// loud as can be is one.
    pub fn of(samples: &[f32], slot: usize) -> Self {
        let slots: Vec<f32> = samples.chunks(slot.max(1)).map(level).collect();
        Self {
            usual: usual(&slots),
            slots,
        }
    }

    /// How much quieter than usual all of `slots` are, from 0 to 1. Nobody speaks
    /// where it is near 1.
    pub fn calm(&self, slots: Range<usize>) -> f32 {
        let heard = self.slots.iter().take(slots.end).skip(slots.start);
        let loudest = heard.copied().reduce(f32::max);
        let quieter = loudest.map_or(0.0, |loudest| self.usual - loudest);
        (quieter / MUCH_QUIETER).clamp(0.0, 1.0)
    }
}

fn level(samples: &[f32]) -> f32 {
    let voiced = samples.windows(2).map(|two| two[1] - RUMBLE * two[0]);
    let power: f32 = voiced.map(|sample| sample * sample).sum();
    (10.0 * (power / samples.len() as f32).log10()).max(SILENCE)
}

// As loud as the louder quarter of it begins to be: what is said, where someone speaks.
fn usual(slots: &[f32]) -> f32 {
    let mut sorted = slots.to_vec();
    sorted.sort_by(f32::total_cmp);
    sorted.get(sorted.len() * 3 / 4).copied().unwrap_or(SILENCE)
}

#[cfg(test)]
mod tests;
