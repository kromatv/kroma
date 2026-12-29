//! One part of a segment, for a player to show the beginning of a film before
//! the rest of its first scene is there. ffmpeg cuts at keyframes only, up to
//! ten seconds apart; a part ends anywhere, and each but the first goes on from
//! the one before.

use super::excerpt::{Moment, excerpt};
use super::naming::{seg_index, seg_name};

const MOST_PARTS: u32 = 64;

#[derive(Clone, Copy, Debug, PartialEq)]
pub(super) struct Part {
    pub(super) segment: u64,
    at: u32,
    of: u32,
}

impl Part {
    /// The parts of `segment`, which lasts `seconds`, of `each` second or less.
    pub(super) fn all(segment: u64, seconds: f64, each: f64) -> impl Iterator<Item = Self> {
        let of = ((seconds / each).ceil() as u32).clamp(1, MOST_PARTS);
        (0..of).map(move |at| Self { segment, at, of })
    }

    pub(super) fn of_name(name: &str) -> Option<Self> {
        let (segment, share) = name.strip_suffix(".m4s")?.split_once('.')?;
        let (at, of) = share.split_once("of")?;
        let part = Self {
            segment: seg_index(&format!("{segment}.m4s"))?,
            at: at.parse().ok()?,
            of: of.parse().ok()?,
        };
        (part.at < part.of && part.of <= MOST_PARTS).then_some(part)
    }

    pub(super) fn name(self) -> String {
        let segment = seg_name(self.segment);
        let segment = segment.trim_suffix(".m4s");
        format!("{segment}.{}of{}.m4s", self.at, self.of)
    }

    pub(super) fn is_last(self) -> bool {
        self.at + 1 == self.of
    }

    pub(super) fn seconds(self, whole: f64) -> f64 {
        whole / f64::from(self.of)
    }

    /// This part of `segment`. One that cannot be taken apart is its own first
    /// part, and has nothing in the others.
    pub(super) fn out_of(self, segment: &[u8]) -> Vec<u8> {
        match excerpt(segment, |moment| self.holds(moment)) {
            Some(part) => part,
            None if self.at == 0 => segment.to_vec(),
            None => Vec::new(),
        }
    }

    fn holds(self, moment: &Moment) -> bool {
        let (at, of) = (u128::from(self.at), u128::from(self.of));
        let place = (u128::from(moment.since) * of).checked_div(u128::from(moment.of));
        place.unwrap_or(0) == at
    }
}

#[cfg(test)]
mod tests;
