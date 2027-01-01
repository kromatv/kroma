use std::io;

use kv1_sound::Mono;

use crate::film::Film;
use crate::wanted::Sound;

/// The sound of a film on one speaker, for what writes down what is said in it.
pub struct Speech<'a> {
    film: &'a Film,
    sound: &'a Sound,
    mono: Mono,
    clock: Clock,
}

/// Where in the film its sound has come to, in samples of the track.
struct Clock {
    given: u64,
    /// The sample the film ends with.
    end: u64,
    /// How many samples apart two blocks still follow each other: a file may round the
    /// time of each.
    near: u64,
}

/// What comes before a block, and how much of its beginning was heard already.
#[derive(Debug, PartialEq)]
struct Turn {
    silent: u64,
    early: u64,
}

impl Film {
    /// The first sound it was opened for, on one speaker and at `rate` samples a
    /// second. `None` where that sound is one players are only ever given as it is.
    pub fn speech(&self, rate: u32) -> Option<Speech<'_>> {
        let sound = self.sounds().first()?;
        Some(Speech {
            film: self,
            sound,
            mono: sound.mono(rate)?,
            clock: Clock::new(sound.track().rate, self.seconds()),
        })
    }
}

impl Speech<'_> {
    /// Gives `told` the sound from the beginning of the film on, a little at a time,
    /// until it says no. What is said at a moment of the film is found at that moment
    /// of the sound: where the film has none for a while, there is silence.
    pub fn tell(mut self, mut told: impl FnMut(&[f32]) -> bool) -> io::Result<()> {
        let film = self.film;
        let is_all = film.blocks(0, |time, held| self.hear((time, held), &mut told))?;
        if is_all {
            told(self.mono.finish());
        }
        Ok(())
    }

    fn hear(&mut self, (time, held): (i64, &[u8]), told: &mut impl FnMut(&[f32]) -> bool) -> bool {
        let lasting = self.sound.lasting();
        let Some(at) = self.sound.place(time) else {
            self.mono.hear(held, lasting as usize);
            return true;
        };
        let turn = self.clock.hear(at, lasting);
        self.wait(turn.silent, told) && told(self.mono.hear(held, turn.early as usize))
    }

    fn wait(&mut self, silent: u64, told: &mut impl FnMut(&[f32]) -> bool) -> bool {
        const A_TIME: u64 = 1 << 16;
        let mut times = (0..silent).step_by(A_TIME as usize);
        times.all(|from| {
            let samples = (silent - from).min(A_TIME);
            told(self.mono.pause(samples as usize))
        })
    }
}

impl Clock {
    fn new(rate: u32, seconds: f64) -> Self {
        Self {
            given: 0,
            end: (seconds * f64::from(rate)) as u64,
            near: u64::from(rate / 100),
        }
    }

    // A block that the file says begins at the sample `at` and is `lasting` long.
    fn hear(&mut self, at: u64, lasting: u64) -> Turn {
        let is_apart = at < self.end && at.abs_diff(self.given) > self.near;
        let at = if is_apart { at } else { self.given };
        let turn = Turn {
            silent: at.saturating_sub(self.given),
            early: self.given.saturating_sub(at),
        };
        self.given = self.given.max(at + lasting);
        turn
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const LASTING: u64 = 1_536;

    fn clock() -> Clock {
        Clock::new(48_000, 60.0)
    }

    fn turn(silent: u64, early: u64) -> Turn {
        Turn { silent, early }
    }

    #[test]
    fn blocks_whose_times_are_rounded_follow_each_other() {
        let mut clock = clock();

        let turns = [0, LASTING + 40, 2 * LASTING - 400, 3 * LASTING + 480];

        for at in turns {
            assert_eq!(clock.hear(at, LASTING), turn(0, 0), "{at}");
        }
    }

    #[test]
    fn what_comes_late_comes_after_silence() {
        let mut clock = clock();

        assert_eq!(clock.hear(481, LASTING), turn(481, 0));
        assert_eq!(clock.hear(481 + LASTING, LASTING), turn(0, 0));
        assert_eq!(
            clock.hear(20_000, LASTING),
            turn(20_000 - 481 - 2 * LASTING, 0)
        );
    }

    #[test]
    fn what_was_heard_already_is_not_heard_again() {
        let mut clock = clock();
        clock.hear(0, 3 * LASTING);

        assert_eq!(clock.hear(LASTING, 3 * LASTING), turn(0, 2 * LASTING));
        assert_eq!(clock.hear(0, LASTING), turn(0, 4 * LASTING));
        assert_eq!(clock.hear(4 * LASTING, LASTING), turn(0, 0));
    }

    #[test]
    fn a_block_said_to_come_after_the_film_follows_the_one_before() {
        let mut clock = clock();
        clock.hear(0, LASTING);

        assert_eq!(clock.hear(u64::MAX / 2, LASTING), turn(0, 0));
        assert_eq!(clock.hear(2 * LASTING, LASTING), turn(0, 0));
    }
}
