use std::array::from_fn;
use std::f32::consts::PI;

use super::places::{PLACES, middle, told};
use super::told::WIDTHS;
use crate::aac::highs::slot::Points;

/// How many of the lowest places echo over and over, and how many after them once.
const OFTEN: usize = 30;
const ONCE: usize = 12;
/// The others are only heard a slot later.
const LATER: usize = PLACES - OFTEN - ONCE;

/// How many slots it takes before each of these echoes.
const FIRST: usize = 2;
const LONG: usize = 14;
/// The links of a chain in which each echoes again: after how many slots, how loud, and how
/// far it is turned in the middle of a band.
const LINKS: [(usize, f32, f32); 3] = [
    (3, 0.651_439_1, 0.43),
    (4, 0.564_718_1, 0.75),
    (5, 0.489_541_65, 0.347),
];
const TURNED: f32 = 0.39;

/// What a channel would sound like from everywhere around.
pub(super) struct Echo {
    told: [usize; PLACES],
    fading: Fading,
    often: Ring<OFTEN>,
    turned: Points<OFTEN>,
    links: [Link; LINKS.len()],
    once: Ring<ONCE>,
    later: Ring<LATER>,
}

struct Link {
    held: Ring<OFTEN>,
    turned: Points<OFTEN>,
    loud: [f32; OFTEN],
    less: [f32; OFTEN],
}

impl Echo {
    pub(super) fn new() -> Self {
        Self {
            told: told(),
            fading: Fading::default(),
            often: Ring::of(FIRST),
            turned: turned(TURNED),
            links: LINKS.map(|(slots, loud, turn)| Link::of(slots, loud, turn)),
            once: Ring::of(LONG),
            later: Ring::of(1),
        }
    }

    /// The echo of what was heard, a slot after the one before.
    pub(super) fn next(&mut self, heard: &Points<PLACES>) -> Points<PLACES> {
        let mut echo = Points::SILENT;
        let often = self.often.next(heard.some(0)).turned(&self.turned);
        let often = self
            .links
            .iter_mut()
            .fold(often, |heard, link| link.next(&heard));
        echo.put(0, &often);
        echo.put(OFTEN, &self.once.next(heard.some(OFTEN)));
        echo.put(OFTEN + ONCE, &self.later.next(heard.some(OFTEN + ONCE)));
        let mut power = [0.0; WIDTHS];
        for ((re, im), told) in heard.re.iter().zip(&heard.im).zip(&self.told) {
            power[*told] += re * re + im * im;
        }
        let loud = self.fading.next(&power);
        echo.times(&self.told.map(|told| loud[told]))
    }
}

fn turned(turn: f32) -> Points<OFTEN> {
    let angle = |place| -PI * turn * middle(place);
    Points {
        re: from_fn(|place| angle(place).cos()),
        im: from_fn(|place| angle(place).sin()),
    }
}

impl Link {
    fn of(slots: usize, loud: f32, turn: f32) -> Self {
        /// From where on the echo is less loud, and by how much with each place.
        const AS_LOUD: usize = 10;
        const LESS: f32 = 0.05;
        let loud = from_fn(|place| loud * (1.0 - LESS * place.saturating_sub(AS_LOUD) as f32));
        Self {
            held: Ring::of(slots),
            turned: turned(turn),
            less: loud.map(|loud| -loud),
            loud,
        }
    }

    fn next(&mut self, heard: &Points<OFTEN>) -> Points<OFTEN> {
        let echo = self.held.oldest();
        let out = echo.turned(&self.turned).with(heard, &self.less);
        *echo = heard.with(&out, &self.loud);
        out
    }
}

/// The last few slots.
struct Ring<const N: usize> {
    held: Vec<Points<N>>,
    at: usize,
}

impl<const N: usize> Ring<N> {
    fn of(slots: usize) -> Self {
        Self {
            held: vec![Points::SILENT; slots],
            at: 0,
        }
    }

    // The oldest of them, which the newest is to take the place of.
    fn oldest(&mut self) -> &mut Points<N> {
        self.at = (self.at + 1) % self.held.len();
        &mut self.held[self.at]
    }

    fn next(&mut self, newest: Points<N>) -> Points<N> {
        std::mem::replace(self.oldest(), newest)
    }
}

/// How loud each band is, to leave out the echo of what is over at once.
#[derive(Default)]
struct Fading {
    most: [f32; WIDTHS],
    /// How loud it is over some time, and how far under the loudest.
    loud: [f32; WIDTHS],
    under: [f32; WIDTHS],
}

impl Fading {
    fn next(&mut self, power: &[f32; WIDTHS]) -> [f32; WIDTHS] {
        const FADES: f32 = 0.765_928_3;
        const FOLLOWS: f32 = 0.25;
        const LEAST: f32 = 1.5;
        from_fn(|band| {
            let now = power[band];
            self.most[band] = (self.most[band] * FADES).max(now);
            self.loud[band] += FOLLOWS * (now - self.loud[band]);
            self.under[band] += FOLLOWS * (self.most[band] - now - self.under[band]);
            let under = LEAST * self.under[band];
            if under > self.loud[band] {
                self.loud[band] / under
            } else {
                1.0
            }
        })
    }
}

#[cfg(test)]
mod tests;
