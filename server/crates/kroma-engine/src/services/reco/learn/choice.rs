const OTHERS: usize = 300;
const ROUNDS: usize = 12;
const HALVINGS: usize = 8;
const SETTLED: f64 = 1e-6;
const LEAST_SPREAD: f64 = 1e-6;

type Vector<const N: usize> = [f64; N];
type Matrix<const N: usize> = [Vector<N>; N];

/// A title taken, and some of the ones left beside it, each read by the same
/// `N` signals.
#[derive(Debug, Clone)]
pub struct Choice<const N: usize> {
    pub viewer: String,
    taken: [f32; N],
    left: Vec<[f32; N]>,
}

impl<const N: usize> Choice<N> {
    /// `readings[taken]` against at most 300 of the others, spread evenly over
    /// them from a start that moves with `turn`.
    pub fn new(viewer: &str, (readings, taken): (&[[f32; N]], usize), turn: usize) -> Self {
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

    fn readings(&self) -> impl Iterator<Item = &[f32; N]> {
        std::iter::once(&self.taken).chain(&self.left)
    }

    fn odds(&self, weights: &Vector<N>) -> (Vec<f64>, f64) {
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
pub struct Start<'a, const N: usize> {
    pub weights: &'a [f32; N],
    pub hold: f64,
}

/// The weights under which `choices` were the likeliest, held to `start`.
pub fn fit<const N: usize>(choices: &[&Choice<N>], start: &Start<N>) -> [f32; N] {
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
pub fn likelihood<const N: usize>(choices: &[&Choice<N>], weights: &[f32; N]) -> f64 {
    let weights = wide(weights);
    let sum: f64 = choices.iter().map(|choice| choice.odds(&weights).1).sum();
    sum / choices.len().max(1) as f64
}

/// How far each signal spreads among the titles of one choice.
pub fn spread<const N: usize>(choices: &[&Choice<N>]) -> [f64; N] {
    let mut sum = [0.0; N];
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

fn wide<const N: usize>(reading: &[f32; N]) -> Vector<N> {
    reading.map(f64::from)
}

fn dot<const N: usize>(weights: &Vector<N>, reading: &[f32; N]) -> f64 {
    weights
        .iter()
        .zip(reading)
        .map(|(weight, value)| weight * f64::from(*value))
        .sum()
}

fn worth_of<const N: usize>(
    choices: &[&Choice<N>],
    (weights, prior): (&Vector<N>, &Vector<N>),
    hold: &Vector<N>,
) -> f64 {
    let chosen: f64 = choices.iter().map(|choice| choice.odds(weights).1).sum();
    let strayed: f64 = (0..N)
        .map(|k| hold[k] * (weights[k] - prior[k]).powi(2))
        .sum();
    chosen - strayed / 2.0
}

fn slope<const N: usize>(
    choices: &[&Choice<N>],
    (weights, prior): (&Vector<N>, &Vector<N>),
    hold: &Vector<N>,
) -> (Matrix<N>, Vector<N>) {
    let mut bend = [[0.0; N]; N];
    let mut rise = [0.0; N];
    for k in 0..N {
        bend[k][k] = hold[k];
        rise[k] = -hold[k] * (weights[k] - prior[k]);
    }
    for choice in choices {
        lean(choice, weights, (&mut bend, &mut rise));
    }
    (bend, rise)
}

fn lean<const N: usize>(
    choice: &Choice<N>,
    weights: &Vector<N>,
    (bend, rise): (&mut Matrix<N>, &mut Vector<N>),
) {
    let (odds, _) = choice.odds(weights);
    let mut mean = [0.0; N];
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
fn solved<const N: usize>((mut bend, mut rise): (Matrix<N>, Vector<N>)) -> Vector<N> {
    for k in 0..N {
        let pivot = bend[k];
        for row in k + 1..N {
            let share = bend[row][k] / pivot[k];
            for (cell, above) in bend[row].iter_mut().zip(&pivot) {
                *cell -= share * above;
            }
            rise[row] -= share * rise[k];
        }
    }
    for k in (0..N).rev() {
        let known: f64 = (k + 1..N)
            .map(|column| bend[k][column] * rise[column])
            .sum();
        rise[k] = (rise[k] - known) / bend[k][k];
    }
    rise
}

fn climbed<const N: usize>(
    from: &Vector<N>,
    step: &Vector<N>,
    worth: impl Fn(&Vector<N>) -> f64,
) -> Option<(Vector<N>, f64)> {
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
