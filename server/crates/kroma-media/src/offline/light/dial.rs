//! What quality the pieces of a film are asked for on a chip that holds one quality
//! and no weight: the one that makes the whole film weigh what was told.

use std::sync::Mutex;

use crate::ffmpeg_run::Broken;
use crate::hls::Light;
use crate::offline::lock;

const FIRST: u8 = 28;
const FINEST: f64 = 26.0;
const COARSEST: f64 = 36.0;
const HALVES_THE_WEIGHT: f64 = 6.0;

/// Tells how the next piece of a film is made light, from what those before it
/// weighed.
pub(super) struct Dial {
    light: Light,
    coarsest: f64,
    state: Mutex<State>,
}

#[derive(Default)]
struct State {
    is_given_up: bool,
    film: f64,
    bits_at_the_first: f64,
}

impl Dial {
    pub(super) fn new(light: Light) -> Self {
        Self {
            light,
            coarsest: COARSEST,
            state: Mutex::default(),
        }
    }

    /// The same for pieces that may weigh more than was told rather than be any coarser.
    pub(super) fn no_coarser_than(self, coarsest: f64) -> Self {
        Self { coarsest, ..self }
    }

    pub(super) fn light(&self) -> Light {
        let state = lock(&self.state);
        let quality = state.quality(self.light.codec().bits_per_second() as f64);
        let held = self.light.held_to(quality.min(self.coarsest) as u8).filter(|_| !state.is_given_up);
        held.unwrap_or(self.light)
    }

    /// Whether the piece `made` failed for the quality it was held to, which none is
    /// from then on.
    pub(super) fn gives_up<T>(&self, made: &Result<T, Broken>) -> bool {
        let Err(Broken::Failed(error)) = made else {
            return false;
        };
        let held = self.light().quality().is_some();
        if held {
            tracing::info!(%error, "this chip has no part that does nothing but encode");
            lock(&self.state).is_given_up = true;
        }
        held
    }

    /// Learns from a piece made as `light`, of so many seconds and bytes.
    pub(super) fn made(&self, light: &Light, (film, bytes): (f64, u64)) {
        let Some(quality) = light.quality() else {
            return;
        };
        let finer = (f64::from(quality) - f64::from(FIRST)) / HALVES_THE_WEIGHT;
        let mut state = lock(&self.state);
        state.film += film;
        state.bits_at_the_first += bytes as f64 * 8.0 * finer.exp2();
    }
}

impl State {
    fn quality(&self, bits_per_second: f64) -> f64 {
        let weighed = self.bits_at_the_first / self.film;
        if !weighed.is_normal() {
            return f64::from(FIRST);
        }
        let coarser = HALVES_THE_WEIGHT * (weighed / bits_per_second).log2();
        (f64::from(FIRST) + coarser).round().clamp(FINEST, COARSEST)
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::offline::tests::light::{light_on_a_chip, light_on_the_cpu};

    const PIECE: f64 = 30.0;

    /// The quality asked for after pieces that weigh `each` times what was told when
    /// they are held to the first one.
    fn asked_after(each: &[f64]) -> u8 {
        let dial = Dial::new(light_on_a_chip());
        for weighs in each {
            let light = dial.light();
            let coarser = (f64::from(light.quality().unwrap()) - f64::from(FIRST)) / HALVES_THE_WEIGHT;
            let told = light.codec().bits_per_second() as f64 / 8.0 * PIECE;
            dial.made(&light, (PIECE, (told * weighs / coarser.exp2()) as u64));
        }
        dial.light().quality().unwrap()
    }

    #[test]
    fn a_film_that_weighs_more_than_was_told_is_made_coarser_until_it_does_not() {
        assert_eq!(asked_after(&[]), FIRST);
        assert_eq!(asked_after(&[1.0]), 28);
        assert_eq!(asked_after(&[2.0]), 34);
        assert_eq!(asked_after(&[2.0, 2.0, 2.0]), 34);
        assert_eq!(asked_after(&[1.0, 3.0]), 34);
        assert_eq!(asked_after(&[100.0]), 36);
    }

    #[test]
    fn a_film_that_weighs_nothing_or_less_than_was_told_stays_fine_enough() {
        assert_eq!(asked_after(&[0.0]), FIRST);
        assert_eq!(asked_after(&[0.5]), 26);
        assert_eq!(asked_after(&[1.05, 0.95, 1.0]), 28);
    }

    #[test]
    fn a_chip_without_the_part_that_only_encodes_makes_every_piece_as_before() {
        let dial = Dial::new(light_on_a_chip());
        let refused: Result<(), _> = Err(Broken::Failed("no usable entrypoint".to_owned()));

        let stopped = dial.gives_up::<()>(&Err(Broken::Cancelled));
        let first = dial.gives_up(&refused);
        dial.made(&dial.light(), (PIECE, u64::MAX));

        assert!(!stopped && first && !dial.gives_up(&refused));
        assert_eq!(dial.light(), dial.light);
        assert_eq!(Dial::new(light_on_the_cpu()).light(), light_on_the_cpu());
    }
}
