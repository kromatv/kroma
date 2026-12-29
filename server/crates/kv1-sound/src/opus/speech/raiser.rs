use super::fixed::{part, rounded, sample};

// The two filters that double how many samples there are, one for each half.
const EVEN: [i32; 3] = [1746, 14_986, 39_083];
const ODD: [i32; 3] = [6854, 25_769, 55_542];

// How much of the four samples before and the four after goes in one that is so
// many twelfths of the way between, the last four from the table turned round.
const BETWEEN: [[i32; 4]; 12] = [
    [189, -600, 617, 30_567],
    [117, -159, -1070, 29_704],
    [52, 221, -2392, 28_276],
    [-4, 529, -3350, 26_341],
    [-48, 758, -3956, 23_973],
    [-80, 905, -4235, 21_254],
    [-99, 972, -4222, 18_278],
    [-107, 967, -3957, 15_143],
    [-103, 896, -3487, 11_950],
    [-91, 773, -2865, 8798],
    [-71, 611, -2143, 5784],
    [-46, 425, -1375, 2996],
];

/// Brings the samples of a channel to 48 kHz.
#[derive(Clone)]
pub(super) struct Raiser {
    /// How many samples come later, for every rate to be as late.
    late: Vec<i32>,
    even: [i32; 3],
    odd: [i32; 3],
    doubled: Vec<i32>,
    /// How far apart two samples are, in twelfths of one of the doubled.
    step: usize,
}

impl Raiser {
    /// For samples at `rate` kHz: 8, 12 or 16.
    pub(super) fn new(rate: usize) -> Self {
        let late = match rate {
            16 => 7,
            12 => 4,
            _ => 0,
        };
        Self {
            late: vec![0; late],
            even: [0; 3],
            odd: [0; 3],
            doubled: vec![0; 8],
            step: rate / 2,
        }
    }

    pub(super) fn raise(&mut self, samples: &[i32], sound: &mut Vec<f32>) {
        self.late.extend(samples);
        for sample in &self.late[..samples.len()] {
            let loud = sample << 10;
            self.doubled.push(halfway(&mut self.even, EVEN, loud));
            self.doubled.push(halfway(&mut self.odd, ODD, loud));
        }
        self.late.drain(..samples.len());
        let end = 12 * 2 * samples.len();
        for at in (0..end).step_by(self.step) {
            let around = &self.doubled[at / 12..][..8];
            let (before, after) = (BETWEEN[at % 12], BETWEEN[11 - at % 12]);
            let weights = before.iter().chain(after.iter().rev());
            let sum: i32 = around.iter().zip(weights).map(|(one, by)| one * by).sum();
            sound.push(sample(rounded(sum, 15)) as f32);
        }
        self.doubled.drain(..2 * samples.len());
    }
}

fn halfway(held: &mut [i32; 3], weights: [i32; 3], loud: i32) -> i32 {
    let mut now = loud;
    for (held, weight) in held.iter_mut().zip(weights) {
        let more = part(now - *held, weight);
        (now, *held) = (*held + more, now + more);
    }
    sample(rounded(now, 10))
}

#[cfg(test)]
mod tests;
