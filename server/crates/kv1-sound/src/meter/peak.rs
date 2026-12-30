use std::f32::consts::PI;

use super::{CINEMA, Moment};

/// How many samples tell what the sound comes to between two of them.
const REACH: usize = 32;
const BETWEEN: usize = 3;
/// How many moments are looked at together.
const RUN: usize = 64;

/// The loudest a track comes to, at its samples and at three places between each
/// two of them.
pub(super) struct Peak {
    kept: Vec<f32>,
    between: Between,
    loudest: f32,
}

struct Between {
    parts: [[f32; REACH]; BETWEEN],
    /// How much louder than all of its samples a sound can be between them.
    most: f32,
}

impl Peak {
    pub(super) fn new() -> Self {
        Self {
            kept: vec![0.0; REACH / 2 * CINEMA],
            between: Between::new(),
            loudest: 0.0,
        }
    }

    /// Hears `sound`, a sample for each speaker after another.
    pub(super) fn hear(&mut self, sound: &[f32]) {
        self.loudest = loudest(sound).max(self.loudest);
        self.kept.extend_from_slice(sound);
        let (moments, _) = self.kept.as_chunks::<CINEMA>();
        let runs = moments.len().saturating_sub(REACH) / RUN;
        for run in 0..runs {
            let moments = &moments[run * RUN..][..RUN + REACH];
            if loudest(moments.as_flattened()) * self.between.most > self.loudest {
                self.loudest = self.between.loudest(moments).max(self.loudest);
            }
        }
        self.kept.drain(..runs * RUN * CINEMA);
    }

    /// As loud as 16 bits can be.
    pub(super) fn loudest(&self) -> f32 {
        self.loudest
    }
}

fn loudest(sound: &[f32]) -> f32 {
    let mut most = [0f32; 8];
    let (runs, rest) = sound.as_chunks::<8>();
    for run in runs {
        most = std::array::from_fn(|at| louder(most[at], run[at].abs()));
    }
    let rest = rest.iter().map(|sample| sample.abs());
    most.into_iter().chain(rest).fold(0.0, louder)
}

#[inline(always)]
fn louder(one: f32, other: f32) -> f32 {
    if other > one { other } else { one }
}

impl Between {
    fn new() -> Self {
        let part = |part: usize| part_of((part + 1) as f32 / (BETWEEN + 1) as f32);
        let parts = std::array::from_fn(part);
        let all = parts.map(|part: [f32; REACH]| part.iter().map(|by| by.abs()).sum::<f32>());
        Self {
            parts,
            most: all.into_iter().fold(1.0, f32::max),
        }
    }

    fn loudest(&self, moments: &[Moment]) -> f32 {
        let of = |speaker: usize| {
            let mut samples = [0f32; RUN + REACH];
            for (sample, moment) in samples.iter_mut().zip(moments) {
                *sample = moment[speaker];
            }
            let sums = samples
                .windows(REACH)
                .flat_map(|run| self.parts.iter().map(move |part| sum(run, part)));
            sums.fold(0.0, |most, sum| louder(most, sum.abs()))
        };
        (0..CINEMA).map(of).fold(0.0, louder)
    }
}

#[inline(always)]
fn sum(samples: &[f32], part: &[f32; REACH]) -> f32 {
    let mut sums = [0f32; 4];
    let runs = samples
        .as_chunks::<4>()
        .0
        .iter()
        .zip(part.as_chunks::<4>().0);
    for (samples, part) in runs {
        sums = std::array::from_fn(|at| sums[at] + samples[at] * part[at]);
    }
    sums.iter().sum()
}

// What each sample around is worth `after` the one in the middle, by a wave that
// fades out.
fn part_of(after: f32) -> [f32; REACH] {
    let half = (REACH / 2) as f32;
    let part = std::array::from_fn(|at| {
        let away = PI * (at as f32 - half + 1.0 - after);
        away.sin() / away * (away / 2.0 / half).cos().powi(2)
    });
    let all: f32 = part.iter().sum();
    part.map(|by| by / all)
}
