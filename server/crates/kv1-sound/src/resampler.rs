use std::f64::consts::PI;

const TOGETHER: usize = 16;

/// Gives sound as another number of samples a second. What they are too few for is
/// taken out of it.
pub(crate) struct Resampler {
    /// What each sample near one that is made counts for, for each place it can have
    /// between two of them.
    weights: Vec<f32>,
    near: usize,
    held: Vec<f32>,
    place: usize,
    places: usize,
    step: usize,
}

impl Resampler {
    /// From `from` samples a second to `to` of them.
    pub(crate) fn new(from: u32, to: u32) -> Self {
        let shared = shared(from, to);
        let (places, step) = ((to / shared) as usize, (from / shared) as usize);
        let around = reach(places, step);
        let weights = (0..places).flat_map(|place| {
            let after = place as f64 / places as f64;
            (1..=2 * around).map(move |at| {
                let away = at as f64 - around as f64 - after;
                weight(away, around as f64, (places, step))
            })
        });
        Self {
            weights: weights.collect(),
            near: 2 * around,
            held: vec![0.0; around - 1],
            place: 0,
            places,
            step,
        }
    }

    /// Adds to `made` what `sound`, the next of it, makes.
    pub(crate) fn add(&mut self, sound: &[f32], made: &mut Vec<f32>) {
        self.held.extend_from_slice(sound);
        let mut from = 0;
        while let Some(near) = self.held.get(from..from + self.near) {
            let weights = &self.weights[self.place * self.near..][..self.near];
            made.push(weighed(near, weights));
            self.place += self.step;
            from += self.place / self.places;
            self.place %= self.places;
        }
        self.held.drain(..from);
    }

    /// Adds what is left once there is no more sound.
    pub(crate) fn finish(&mut self, made: &mut Vec<f32>) {
        self.add(&vec![0.0; self.near / 2], made);
    }
}

fn shared(one: u32, other: u32) -> u32 {
    if other == 0 {
        one
    } else {
        shared(other, one % other)
    }
}

// How many samples count on each side.
fn reach(places: usize, step: usize) -> usize {
    const TURNS: usize = 16;
    (TURNS * step.max(places))
        .div_ceil(places)
        .next_multiple_of(TOGETHER / 2)
}

// A wave that holds all notes below the highest and none above it, under a bell.
fn weight(away: f64, around: f64, (places, step): (usize, usize)) -> f32 {
    const KEPT: f64 = 0.94;
    let highest = match places == step {
        true => 1.0,
        false => KEPT * (places as f64 / step as f64).min(1.0),
    };
    let turned = PI * highest * away;
    let wave = if turned == 0.0 {
        1.0
    } else {
        turned.sin() / turned
    };
    let bell = (PI * away / (2.0 * around)).cos().powi(2);
    (highest * wave * bell) as f32
}

fn weighed(near: &[f32], weights: &[f32]) -> f32 {
    let (near, _) = near.as_chunks::<TOGETHER>();
    let (weights, _) = weights.as_chunks::<TOGETHER>();
    let mut sums = [0f32; TOGETHER];
    for (near, weights) in near.iter().zip(weights) {
        for (sum, (near, weight)) in sums.iter_mut().zip(near.iter().zip(weights)) {
            *sum += near * weight;
        }
    }
    sums.iter().sum()
}

#[cfg(test)]
mod tests;
