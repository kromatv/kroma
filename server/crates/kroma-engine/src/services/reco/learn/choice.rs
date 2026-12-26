use super::{Reading, SIGNALS};

const OTHERS: usize = 300;
const ROUNDS: usize = 12;
const HALVINGS: usize = 8;
const SETTLED: f64 = 1e-6;
const LEAST_SPREAD: f64 = 1e-6;
const COUNT: usize = SIGNALS.len();

type Vector = [f64; COUNT];
type Matrix = [Vector; COUNT];

/// A title a viewer took, and some of the ones they left that day.
#[derive(Debug, Clone)]
pub struct Choice {
    pub viewer: String,
    taken: Reading,
    left: Vec<Reading>,
}

impl Choice {
    /// `readings[taken]` against at most 300 of the others, spread evenly over
    /// them from a start that moves with `turn`.
    pub fn new(viewer: &str, (readings, taken): (&[Reading], usize), turn: usize) -> Self {
        let step = readings.len().div_ceil(OTHERS).max(1);
        let others = readings
            .iter()
            .enumerate()
            .filter(|(index, _)| *index != taken);
        Self {
            viewer: viewer.to_string(),
            taken: readings[taken],
            left: others
                .skip(turn % step)
                .step_by(step)
                .map(|(_, reading)| *reading)
                .collect(),
        }
    }

    fn readings(&self) -> impl Iterator<Item = &Reading> {
        std::iter::once(&self.taken).chain(&self.left)
    }

    fn odds(&self, weights: &Vector) -> (Vec<f64>, f64) {
        let pulls: Vec<f64> = self
            .readings()
            .map(|reading| dot(weights, reading))
            .collect();
        let top = pulls.iter().copied().fold(f64::MIN, f64::max);
        let shares: Vec<f64> = pulls.iter().map(|pull| (pull - top).exp()).collect();
        let total: f64 = shares.iter().sum();
        let likelihood = pulls[0] - top - total.ln();
        (
            shares.iter().map(|share| share / total).collect(),
            likelihood,
        )
    }
}

/// Where a fit starts, and how firmly it is held there: `hold` choices' worth
/// for a signal, whatever its scale.
pub struct Start<'a> {
    pub weights: &'a Reading,
    pub hold: f64,
}

/// The weights under which `choices` were the likeliest, held to `start`.
pub fn fit(choices: &[&Choice], start: &Start) -> Reading {
    let prior = wide(start.weights);
    let hold = spread(choices).map(|spread| start.hold * (spread * spread).max(LEAST_SPREAD));
    let mut weights = prior;
    let mut worth = worth_of(choices, (&weights, &prior), &hold);
    for _ in 0..ROUNDS {
        let step = solved(slope(choices, (&weights, &prior), &hold));
        let Some((next, better)) = climbed(&weights, &step, |weights| {
            worth_of(choices, (weights, &prior), &hold)
        })
        .filter(|(_, better)| *better > worth + SETTLED) else {
            break;
        };
        (weights, worth) = (next, better);
    }
    weights.map(|weight| weight as f32)
}

/// The mean log-likelihood of `choices` under `weights`.
pub fn likelihood(choices: &[&Choice], weights: &Reading) -> f64 {
    let weights = wide(weights);
    let sum: f64 = choices.iter().map(|choice| choice.odds(&weights).1).sum();
    sum / choices.len().max(1) as f64
}

/// How far each signal spreads among the titles of one choice.
pub fn spread(choices: &[&Choice]) -> Vector {
    let mut sum = [0.0; COUNT];
    for choice in choices {
        let count = (1 + choice.left.len()) as f64;
        for (k, sum) in sum.iter_mut().enumerate() {
            let values = || choice.readings().map(|reading| f64::from(reading[k]));
            let mean = values().sum::<f64>() / count;
            *sum += values().map(|value| (value - mean).powi(2)).sum::<f64>() / count;
        }
    }
    sum.map(|sum| (sum / choices.len().max(1) as f64).sqrt())
}

fn wide(reading: &Reading) -> Vector {
    reading.map(f64::from)
}

fn dot(weights: &Vector, reading: &Reading) -> f64 {
    weights
        .iter()
        .zip(reading)
        .map(|(weight, value)| weight * f64::from(*value))
        .sum()
}

fn worth_of(choices: &[&Choice], (weights, prior): (&Vector, &Vector), hold: &Vector) -> f64 {
    let chosen: f64 = choices.iter().map(|choice| choice.odds(weights).1).sum();
    let strayed: f64 = (0..COUNT)
        .map(|k| hold[k] * (weights[k] - prior[k]).powi(2))
        .sum();
    chosen - strayed / 2.0
}

fn slope(
    choices: &[&Choice],
    (weights, prior): (&Vector, &Vector),
    hold: &Vector,
) -> (Matrix, Vector) {
    let mut bend = [[0.0; COUNT]; COUNT];
    let mut rise = [0.0; COUNT];
    for k in 0..COUNT {
        bend[k][k] = hold[k];
        rise[k] = -hold[k] * (weights[k] - prior[k]);
    }
    for choice in choices {
        lean(choice, weights, (&mut bend, &mut rise));
    }
    (bend, rise)
}

fn lean(choice: &Choice, weights: &Vector, (bend, rise): (&mut Matrix, &mut Vector)) {
    let (odds, _) = choice.odds(weights);
    let mut mean = [0.0; COUNT];
    for (reading, odd) in choice.readings().zip(&odds) {
        for (mean, value) in mean.iter_mut().zip(reading) {
            *mean += odd * f64::from(*value);
        }
    }
    for (k, rise) in rise.iter_mut().enumerate() {
        *rise += f64::from(choice.taken[k]) - mean[k];
    }
    for (reading, odd) in choice.readings().zip(&odds) {
        for (k, row) in bend.iter_mut().enumerate() {
            let apart = odd * (f64::from(reading[k]) - mean[k]);
            for (cell, (value, mean)) in row.iter_mut().zip(reading.iter().zip(&mean)) {
                *cell += apart * (f64::from(*value) - mean);
            }
        }
    }
}

// Gauss's elimination. The matrix is positive definite, so no pivot is zero.
fn solved((mut bend, mut rise): (Matrix, Vector)) -> Vector {
    for k in 0..COUNT {
        let pivot = bend[k];
        for row in k + 1..COUNT {
            let share = bend[row][k] / pivot[k];
            for (cell, above) in bend[row].iter_mut().zip(&pivot) {
                *cell -= share * above;
            }
            rise[row] -= share * rise[k];
        }
    }
    for k in (0..COUNT).rev() {
        let known: f64 = (k + 1..COUNT)
            .map(|column| bend[k][column] * rise[column])
            .sum();
        rise[k] = (rise[k] - known) / bend[k][k];
    }
    rise
}

fn climbed(from: &Vector, step: &Vector, worth: impl Fn(&Vector) -> f64) -> Option<(Vector, f64)> {
    let here = worth(from);
    (0..HALVINGS)
        .map(|halvings| {
            let share = 0.5f64.powi(halvings as i32);
            let next = std::array::from_fn(|k| from[k] + share * step[k]);
            (next, worth(&next))
        })
        .find(|(_, there)| *there > here)
}

#[cfg(test)]
mod tests;
