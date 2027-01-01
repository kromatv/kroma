use std::f32::consts::{FRAC_1_SQRT_2, SQRT_2};

/// How much there is of the one channel on the left and on the right, and then of its echo.
pub(super) type Turn = [f32; 4];

/// The one channel on both sides, and no echo.
pub(super) const MIDDLE: Turn = [1.0, 1.0, 0.0, 0.0];

/// How two sides that are more or less alike are made.
#[derive(Clone, Copy, PartialEq, Eq)]
pub(super) enum Way {
    /// By as much echo on each as its loudness asks for.
    Even,
    /// By as much of the channel as can be.
    Mostly,
}

/// What makes the left so many decibels louder than the right, and both so much alike.
pub(super) fn turn((louder, alike): (f32, f32), way: Way) -> Turn {
    let louder = 10.0_f32.powf(louder / 20.0);
    match way {
        Way::Even => even(louder, alike),
        Way::Mostly => mostly(louder, alike),
    }
}

fn even(louder: f32, alike: f32) -> Turn {
    let right = SQRT_2 / louder.hypot(1.0);
    let left = louder * right;
    let apart = alike.acos() / 2.0;
    let aside = apart * (right - left) * FRAC_1_SQRT_2;
    [
        left * (aside + apart).cos(),
        right * (aside - apart).cos(),
        left * (aside + apart).sin(),
        right * (aside - apart).sin(),
    ]
}

fn mostly(louder: f32, alike: f32) -> Turn {
    const LEAST: f32 = 0.05;
    let alike = alike.max(LEAST);
    let aside = (2.0 * louder * alike).atan2(louder * louder - 1.0) / 2.0;
    let sum = louder + 1.0 / louder;
    let most = (1.0 + (4.0 * alike * alike - 4.0) / (sum * sum)).sqrt();
    let echo = most.acos() / 2.0;
    [
        SQRT_2 * aside.cos() * echo.cos(),
        SQRT_2 * aside.sin() * echo.cos(),
        -SQRT_2 * aside.sin() * echo.sin(),
        SQRT_2 * aside.cos() * echo.sin(),
    ]
}

#[cfg(test)]
mod tests;
