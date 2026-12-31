//! Where a passage is cut: in a pause of what is said, and on one of the film's own
//! cuts, where there is such a place near.

use std::io;
use std::ops::Range;

use kv1_sound::{Blend, Pauses};

use super::{Cut, PIECE_SECONDS};
use crate::film::Film;
use crate::source::Span;

const LOOK_BACK: usize = 4;
/// How many slots of sound there are in a second, and how many samples a slot.
const SLOTS: i64 = 12;
const SLOT: usize = 666;

const ON_A_CUT: f32 = 0.3;
const GLIMPSE: f32 = -0.5;
const A_SECOND_OFF: f32 = -0.1;

/// A part of the film to cut in.
struct Stretch {
    /// When its pictures can end, on the clock of the picture.
    ends: Vec<i64>,
    /// How calm its sound is, with the second it begins at and the one it ends at.
    heard: Option<(Pauses, Range<f64>)>,
}

impl Film {
    /// A passage of about `seconds` that begins near `moment`, or `None` where a player
    /// can begin nowhere near.
    pub(super) fn passage_by(&self, (moment, seconds): (f64, f64)) -> io::Result<Option<Cut>> {
        let Some(first) = self.opening_by(moment)? else {
            return Ok(None);
        };
        let begins = self.shown(self.keys()[first]);
        let usual = begins + self.ticks(seconds);
        let mut spans = self.spans(first, PIECE_SECONDS);
        spans.truncate(spans.partition_point(|span| self.first_shown(*span) < usual));
        let mut edges: Vec<i64> = spans.iter().map(|span| self.first_shown(*span)).collect();
        let last = spans.last().map(|last| self.ending((begins, usual), *last));
        edges.extend(last.transpose()?);
        Ok(Some((spans, edges)))
    }

    // The key near `moment` that a passage begins best with, and by then.
    fn opening_by(&self, moment: f64) -> io::Result<Option<usize>> {
        const AS_FAR_AS: f64 = 2.0;
        let at = self.ticks(moment);
        let after = self.keys().partition_point(|key| self.shown(*key) <= at);
        let mut fit = Vec::new();
        for index in (0..after).rev().take(LOOK_BACK) {
            let key = self.keys()[index];
            let is_far = self.shown(key) < at - self.ticks(AS_FAR_AS);
            if is_far && !fit.is_empty() {
                break;
            }
            if self.begins_well(key)? && self.starts_anew(key)? {
                fit.push(index);
            }
        }
        let [last, .., first] = *fit else {
            return Ok(fit.first().copied());
        };
        let keys = self.keys();
        let stretch = self.stretch(Span {
            from: Some(keys[first]),
            until: keys.get(last + 1).copied(),
        })?;
        let worth = |index: &usize| {
            let begins = self.shown(keys[*index]);
            let calm = stretch.calm(self.seconds_of(begins), 0..3);
            calm + self.cut_at(begins) + self.off(at, begins)
        };
        Ok(highest(fit.into_iter(), worth))
    }

    // Where a passage that began at `begins` ends best in `last`, or where that does.
    fn ending(&self, (begins, usual): (i64, i64), last: Span) -> io::Result<i64> {
        const LEAST: f64 = 0.8;
        const MOST: f64 = 1.2;
        let whole = match last.until {
            Some(until) => self.shown(until) - self.leading(until)?,
            None => self.end(),
        };
        let stretch = self.stretch(last)?;
        let part = |of: f64| begins + ((usual - begins) as f64 * of) as i64;
        let lingers = self.ticks(Blend::LINGERS);
        let fits = part(LEAST)..=part(MOST).min(whole - lingers);
        let ends = stretch.ends.iter().copied();
        let ends = ends.filter(|end| fits.contains(end) && *end > self.first_shown(last));
        let worth = |end: &i64| {
            let calm = stretch.calm(self.seconds_of(*end), -1..4);
            calm + self.cut_at(*end) + self.off(usual, *end)
        };
        Ok(highest(ends, worth).unwrap_or(whole))
    }

    fn stretch(&self, span: Span) -> io::Result<Stretch> {
        let piece = self.piece(span)?;
        let heard = piece.sounds.first().zip(self.sounds().first());
        let heard = heard.and_then(|(heard, sound)| {
            let mut listener = sound.listener()?;
            let blocks = heard
                .places
                .iter()
                .filter_map(|place| piece.read.get(place.clone()));
            let mut pairs = Vec::new();
            blocks.for_each(|block| pairs.extend_from_slice(listener.hear(block)));
            let rate = f64::from(sound.track().rate);
            let from = heard.from as f64 / rate;
            let together = rate as usize / (SLOTS as usize * SLOT);
            let ends = from + pairs.len() as f64 / 2.0 / rate;
            let sum = |pairs: &[i16]| pairs.iter().map(|sample| f32::from(*sample)).sum::<f32>();
            let full = 2.0 * together as f32 * 32768.0;
            let voice: Vec<f32> = pairs
                .chunks(2 * together)
                .map(|pairs| sum(pairs) / full)
                .collect();
            Some((Pauses::of(&voice, SLOT), from..ends))
        });
        Ok(Stretch {
            ends: piece.ends().collect(),
            heard,
        })
    }

    /// What it is worth to begin or to end at `time` for how the film is cut there.
    /// An encoder puts a key sooner than it has to where a shot begins.
    fn cut_at(&self, time: i64) -> f32 {
        const NEAR: usize = 12;
        let keys = self.keys();
        let after = keys.partition_point(|key| self.shown(*key) <= time);
        let apart = |at: usize| keys[at].time - keys[at - 1].time;
        let near = after.saturating_sub(NEAR).max(1)..(after + NEAR).min(keys.len());
        let usual = near.map(apart).max().unwrap_or(0);
        let last = (1..after).next_back();
        let Some(cut) = last.filter(|at| 10 * apart(*at) < 9 * usual) else {
            return 0.0;
        };
        match time - self.shown(keys[cut]) {
            0 => ON_A_CUT,
            shown if shown < self.ticks(1.0) => GLIMPSE,
            _ => 0.0,
        }
    }

    fn off(&self, usual: i64, time: i64) -> f32 {
        A_SECOND_OFF * self.seconds_of((time - usual).abs()) as f32
    }

    fn ticks(&self, seconds: f64) -> i64 {
        (seconds * f64::from(self.picture().scale)).round() as i64
    }

    fn seconds_of(&self, ticks: i64) -> f64 {
        ticks as f64 / f64::from(self.picture().scale)
    }
}

impl Stretch {
    // How calm it is round `second`, over so many slots before it and after.
    fn calm(&self, second: f64, slots: Range<i64>) -> f32 {
        let Some((pauses, heard)) = &self.heard else {
            return 0.0;
        };
        if !heard.contains(&second) {
            return 0.0;
        }
        let at = ((second - heard.start) * SLOTS as f64).round() as i64;
        let [from, until] = [slots.start, slots.end].map(|slot| (at + slot).max(0) as usize);
        pauses.calm(from..until)
    }
}

// The first of those that are worth the most.
fn highest<T>(all: impl Iterator<Item = T>, worth: impl Fn(&T) -> f32) -> Option<T> {
    let each = all.map(|one| (worth(&one), one));
    let best = each.reduce(|best, next| if next.0 > best.0 { next } else { best });
    best.map(|(_, one)| one)
}
