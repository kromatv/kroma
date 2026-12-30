use std::f64::consts::PI;

use super::{CINEMA, LOUDEST, Moment};

const LANES: usize = 8;
type Lane = [f32; LANES];

/// How much a speaker counts: those around more than those in front, and the bass
/// not at all.
const COUNTS: [f64; CINEMA] = [1.0, 1.0, 1.0, 1.41, 1.41, 0.0];
const MIDDLE: usize = 1;
/// A hiss no one hears, for silence not to fade into numbers so small that a
/// processor takes a hundred times longer over them.
const HISS: f32 = 1e-12;

/// How much sound there is, 1.0 being as much as there can be in one channel.
pub(super) struct Powers {
    pub(super) all: f64,
    pub(super) middle: f64,
}

/// The two filters ITU-R BS.1770 hears through: the head of a listener, and the
/// lowest sounds left out.
pub(super) struct Weighting {
    head: Filter,
    lowest: Filter,
}

#[derive(Clone)]
struct Filter {
    ahead: [f32; 3],
    back: [f32; 2],
    held: [Lane; 2],
}

impl Weighting {
    pub(super) fn new(rate: u32) -> Self {
        Self {
            head: head(f64::from(rate)),
            lowest: lowest(f64::from(rate)),
        }
    }

    /// How much sound there is in `moments`, which follow the ones before.
    pub(super) fn powers(&mut self, moments: &[Moment]) -> Powers {
        let (mut head, mut lowest) = (self.head.clone(), self.lowest.clone());
        let mut hiss = HISS;
        let mut sums: Lane = [0.0; LANES];
        for moment in moments {
            let mut lane = [0.0; LANES];
            lane[..CINEMA].copy_from_slice(moment);
            hiss = -hiss;
            let heard = lowest.through(head.through(lane.map(|sample| sample + hiss)));
            sums = std::array::from_fn(|at| sums[at] + heard[at] * heard[at]);
        }
        (self.head, self.lowest) = (head, lowest);
        let most = LOUDEST * LOUDEST * moments.len() as f64;
        let each = sums.map(|sum| f64::from(sum) / most);
        Powers {
            all: each
                .iter()
                .zip(COUNTS)
                .map(|(sum, counts)| sum * counts)
                .sum(),
            middle: each[MIDDLE],
        }
    }
}

impl Filter {
    fn new(ahead: [f64; 3], back: [f64; 2]) -> Self {
        Self {
            ahead: ahead.map(|by| by as f32),
            back: back.map(|by| by as f32),
            held: [[0.0; LANES]; 2],
        }
    }

    #[inline(always)]
    fn through(&mut self, lane: Lane) -> Lane {
        let [first, second] = self.held;
        let out: Lane = std::array::from_fn(|at| self.ahead[0] * lane[at] + first[at]);
        self.held = [
            std::array::from_fn(|at| {
                self.ahead[1] * lane[at] - self.back[0] * out[at] + second[at]
            }),
            std::array::from_fn(|at| self.ahead[2] * lane[at] - self.back[1] * out[at]),
        ];
        out
    }
}

// The standard gives both filters at 48 kHz alone: these are what they are made of,
// for any rate.
fn head(rate: f64) -> Filter {
    const HERTZ: f64 = 1_681.974_450_955_533;
    const DECIBELS: f64 = 3.999_843_853_973_347;
    const SHARPNESS: f64 = 0.707_175_236_955_419_6;
    const BEND: f64 = 0.499_666_774_154_541_6;
    let turn = (PI * HERTZ / rate).tan();
    let (slope, square) = (turn / SHARPNESS, turn * turn);
    let high = 10f64.powf(DECIBELS / 20.0);
    let bent = high.powf(BEND) * slope;
    let all = 1.0 + slope + square;
    Filter::new(
        [
            high + bent + square,
            2.0 * (square - high),
            high - bent + square,
        ]
        .map(|by| by / all),
        [2.0 * (square - 1.0) / all, (1.0 - slope + square) / all],
    )
}

fn lowest(rate: f64) -> Filter {
    const HERTZ: f64 = 38.135_470_876_024_44;
    const SHARPNESS: f64 = 0.500_327_037_323_877_3;
    let turn = (PI * HERTZ / rate).tan();
    let (slope, square) = (turn / SHARPNESS, turn * turn);
    let all = 1.0 + slope + square;
    Filter::new(
        [1.0, -2.0, 1.0],
        [2.0 * (square - 1.0) / all, (1.0 - slope + square) / all],
    )
}
