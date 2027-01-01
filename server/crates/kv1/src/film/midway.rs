use std::io;
use std::sync::Arc;

use super::Film;
use crate::bytes::rescaled;
use crate::showing::Showing;
use crate::source::Chosen;
use crate::track::Key;
use crate::wanted::Sound;

const LOOK_BACK: usize = 16;

impl Film {
    /// The film from the last picture at or before `secs` a player can begin
    /// with, or from its very start.
    pub fn from(self: &Arc<Self>, secs: f64) -> io::Result<Showing> {
        const AT_THE_TOP: f64 = 0.5;
        let keys = self.source.keys();
        let start = (secs * f64::from(self.picture.scale)).round() as i64 + self.begins;
        let after = keys.partition_point(|key| key.time <= start);
        if secs <= AT_THE_TOP || after <= 1 {
            return Ok(Showing::new(self, (0, 0)));
        }
        for index in (1..after).rev().take(LOOK_BACK) {
            if self.begins_well(keys[index])? {
                return self.midway(index);
            }
        }
        self.midway(after - 1)
    }

    // The film from its picture number `first` on, on a clock that begins with what a
    // player is given first.
    fn midway(self: &Arc<Self>, first: usize) -> io::Result<Showing> {
        let zero = self.first_used(self.keys()[first])?;
        Ok(Showing::new(self, (first, zero)))
    }

    // When the first of what is decoded or heard from `key` on is, on the clock of the
    // picture.
    fn first_used(&self, key: Key) -> io::Result<i64> {
        let chosen = Chosen {
            picture: self.picture(),
            sounds: self.sounds().iter().map(Sound::track).collect(),
        };
        let scale = self.picture().scale;
        let decoded = self.shown(key) - self.leading(key)? - self.wait();
        let heard = self.source.heard_from(key, &chosen)?;
        let heard = self.sounds().iter().zip(heard).filter_map(|(sound, time)| {
            let track = sound.track();
            let begins = rescaled(self.begins, (scale, track.scale));
            let from = sound.place(time? - begins)?;
            Some(rescaled(from as i64, (track.rate, scale)))
        });
        Ok(heard.fold(decoded, i64::min).max(0))
    }
}

#[cfg(test)]
mod tests;
