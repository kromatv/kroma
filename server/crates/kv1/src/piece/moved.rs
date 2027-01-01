use std::iter::repeat_n;
use std::ops::Range;

use super::{Heard, Piece};
use crate::bytes::rescaled;
use crate::film::Film;
use crate::standing::go_on_anew;
use crate::track::Track;

/// The samples a sound is to begin and to end with, where a piece is the first or the
/// last of a part of a film.
pub(crate) type Ends = (Option<i64>, Option<i64>);

impl Piece {
    /// Has it counted from `zero`, a moment on the clock of the picture, in place of
    /// the beginning of `film`.
    pub(crate) fn count_from(&mut self, zero: i64, film: &Film) {
        for picture in &mut self.pictures {
            picture.time -= zero;
        }
        for time in self.decoded.iter_mut().chain(&mut self.begins) {
            *time = (*time - zero).max(0);
        }
        for (sound, heard) in film.sounds().iter().zip(&mut self.sounds) {
            let zero = rescaled(zero, (film.picture().scale, sound.track().rate));
            heard.from = heard.from.saturating_sub(zero as u64);
        }
    }

    /// Has a decoder that was given another part of the film go on with this one.
    /// The pictures shown before its first are left out: they lean on some that are
    /// not there.
    pub(crate) fn begin_anew(&mut self, picture: &Track) {
        let Some(first) = self.pictures.first().copied() else {
            return;
        };
        self.pictures.retain(|picture| picture.time >= first.time);
        if let Some(first) = self.read.get_mut(first.range()) {
            go_on_anew(picture, first);
        }
    }

    /// When its pictures may end: each time that all those decoded by then are shown
    /// before, and all the others after.
    pub(crate) fn ends(&self) -> impl Iterator<Item = i64> {
        let mut latest = i64::MIN;
        let each = self.pictures.iter().zip(self.begins.iter().skip(1));
        each.filter_map(move |(picture, next)| {
            latest = latest.max(picture.time);
            (*next > latest).then_some(*next)
        })
    }

    /// Leaves out the pictures that are shown from `end` on.
    pub(crate) fn end_by(&mut self, end: i64) {
        self.pictures.retain(|picture| picture.time < end);
    }

    /// Has its pictures shown `sooner`, until the next ones are, and decoded `wait`
    /// before that.
    pub(crate) fn show_sooner(&mut self, sooner: i64, (until, wait): (i64, i64)) {
        for picture in &mut self.pictures {
            picture.time -= sooner;
        }
        self.time((Some(until), wait));
    }

    /// Has the sound at `nth` go from the first sample of `ends` on and until the
    /// second, with `silence` where the film had it further than what was read of it.
    pub(crate) fn fill(&mut self, nth: usize, (silence, ends): (&[u8], Ends)) {
        let Some(heard) = self.sounds.get_mut(nth) else {
            return;
        };
        if !heard.places.is_empty() {
            let held = heard.made.as_mut().unwrap_or(&mut self.read);
            let silent = held.len()..held.len() + silence.len();
            held.extend(silence);
            heard.fill(silent, ends);
        }
    }
}

impl Heard {
    /// Has it heard `sooner`, and what of it is not heard `within` left out. Each of
    /// its samples begins on a multiple of what one lasts, the nearest there is, so
    /// that those of one part of a film follow those of another.
    pub(crate) fn hear_sooner(&mut self, sooner: i64, within: Range<i64>) {
        let step = i64::from(self.step.max(1));
        let first = (self.from as i64 - sooner + step / 2).div_euclid(step);
        let kept =
            |sample: i64| (place(sample, step) - first).clamp(0, self.places.len() as i64) as usize;
        let (from, until) = (kept(within.start), kept(within.end));
        self.places.truncate(until);
        self.places.drain(..from.min(until));
        self.from = ((first + from as i64) * step).max(0) as u64;
    }

    // Has it led and followed by blocks that are at `silent`, for it to be heard from
    // the first sample said on and until the second.
    fn fill(&mut self, silent: Range<usize>, (from, until): Ends) {
        let step = i64::from(self.step.max(1));
        let begins = self.from as i64 / step;
        let ends = begins + self.places.len() as i64;
        let count = |blocks: Option<i64>| blocks.unwrap_or(0).max(0) as usize;
        let before = count(from.map(|from| begins - place(from, step)));
        let after = count(until.map(|until| place(until, step) - ends));
        self.from -= before as u64 * step as u64;
        self.places.splice(..0, repeat_n(silent.clone(), before));
        self.places.extend(repeat_n(silent, after));
    }
}

// The first block that begins at `sample` or after it.
fn place(sample: i64, step: i64) -> i64 {
    (sample + step - 1).div_euclid(step)
}

#[cfg(test)]
mod tests;
