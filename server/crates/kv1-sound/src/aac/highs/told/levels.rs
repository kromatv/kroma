use super::Plan;

/// The levels of each part, band by band.
pub(super) type Levels<T> = Vec<Vec<T>>;

// How far to a side two channels are where both are as loud.
const BOTH: f32 = 12.0;
// How many steps of 3 dB under the sound the noise is told from.
const NOISE_FROM: f32 = 6.0;
// The quietest level, in steps of 3 dB.
const QUIETEST: f32 = 6.0;

/// The levels of a channel as they are told.
pub(super) struct Coded {
    loud: Levels<i32>,
    noise: Levels<i32>,
    /// How many steps of 3 dB each step of the loudness is.
    step: f32,
}

/// Whether levels are some that a coder would tell.
pub(super) fn are_likely(levels: &[i32]) -> bool {
    const MOST: i32 = 127;
    levels.iter().all(|level| (-MOST..=MOST).contains(level))
}

impl Coded {
    pub(super) fn all(
        plans: &[Plan],
        levels: Vec<(Levels<i32>, Levels<i32>)>,
        is_coarse: bool,
    ) -> Vec<Self> {
        let each = plans.iter().zip(levels);
        each.map(|(plan, (loud, noise))| Self {
            loud,
            noise,
            step: if is_coarse && !plan.grid.is_whole {
                1.0
            } else {
                0.5
            },
        })
        .collect()
    }

    /// The energies, and how much noise there is against the rest.
    pub(super) fn alone(&self) -> (Levels<f32>, Levels<f32>) {
        let loud = |level| (level as f32 * self.step + QUIETEST).exp2();
        let noise = |level| (NOISE_FROM - level as f32).exp2();
        (each(&self.loud, loud), each(&self.noise, noise))
    }
}

/// The same for two channels told by how loud both are and how far to a side.
pub(super) fn set_apart(both: &Coded, side: &Coded) -> [(Levels<f32>, Levels<f32>); 2] {
    let loud = |level| (level as f32 * both.step + QUIETEST + 1.0).exp2();
    let noise = |level| (NOISE_FROM - level as f32 + 1.0).exp2();
    let [left, right] = halves(
        &each(&both.loud, loud),
        &each(&side.loud, |level| (BOTH - level as f32 * side.step).exp2()),
    );
    let [noise_left, noise_right] = halves(
        &each(&both.noise, noise),
        &each(&side.noise, |level| (BOTH - level as f32).exp2()),
    );
    [(left, noise_left), (right, noise_right)]
}

// What the left and the right have of `all`, where the right has so many times more.
fn halves(all: &Levels<f32>, times: &Levels<f32>) -> [Levels<f32>; 2] {
    let left = with(all, times, |all, times| all / (1.0 + times));
    let right = with(&left, times, |left, times| left * times);
    [left, right]
}

fn each(levels: &Levels<i32>, how: impl Fn(i32) -> f32) -> Levels<f32> {
    let part = |part: &Vec<i32>| part.iter().map(|level| how(*level)).collect();
    levels.iter().map(part).collect()
}

fn with(one: &Levels<f32>, other: &Levels<f32>, how: impl Fn(f32, f32) -> f32) -> Levels<f32> {
    let parts = one.iter().zip(other);
    parts
        .map(|(one, other)| {
            one.iter()
                .zip(other)
                .map(|(one, other)| how(*one, *other))
                .collect()
        })
        .collect()
}
