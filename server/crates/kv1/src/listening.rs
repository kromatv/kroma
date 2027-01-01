use std::io;

use kv1_sound::Listener;

use crate::film::Film;
use crate::track::PICTURE;
use crate::wanted::Sound;

const SPEAKERS: usize = 2;

/// The sound of a film from one of its moments on, as two speakers play it.
pub struct Listening<'a> {
    film: &'a Film,
    sound: &'a Sound,
    listener: Listener,
    /// The first sample that is told.
    from: u64,
    /// The picture the film is read from.
    picture: usize,
}

impl Film {
    /// Listens to the first sound it was opened for from `from` on, in seconds.
    /// `None` where that sound is one players are only ever given as it is.
    pub fn listen(&self, from: f64) -> Option<Listening<'_>> {
        let sound = self.sounds().first()?;
        Some(Listening {
            film: self,
            sound,
            listener: sound.listener()?,
            from: (from * f64::from(sound.track().rate)) as u64,
            picture: self.picture_well_before(from),
        })
    }

    /// Has `read` the blocks of its first sound, each with its time, from `picture` on
    /// until it says no. Tells whether it read them all.
    pub(crate) fn blocks(
        &self,
        picture: usize,
        mut read: impl FnMut(i64, &[u8]) -> bool,
    ) -> io::Result<bool> {
        const FIRST: usize = PICTURE + 1;
        let mut buf = Vec::new();
        for span in self.spans(picture, self.seconds_of_a_part()) {
            buf.clear();
            let samples = self.read(span, &mut buf)?;
            let mut heard = samples.iter().filter(|sample| sample.of == FIRST);
            let is_read = heard.all(|at| {
                let held = buf.get(at.range());
                held.is_none_or(|held| read(at.time, held))
            });
            if !is_read {
                return Ok(false);
            }
        }
        Ok(true)
    }

    // The sound that goes with a picture may be in the file before it.
    pub(crate) fn picture_well_before(&self, seconds: f64) -> usize {
        const BEFORE: usize = 2;
        let from = (seconds * f64::from(self.picture().scale)) as i64;
        let after = self.keys().partition_point(|key| self.shown(*key) <= from);
        after.saturating_sub(BEFORE)
    }
}

impl Listening<'_> {
    /// How many samples each speaker plays in a second.
    pub fn rate(&self) -> u32 {
        self.sound.track().rate
    }

    /// Gives `told` the sound a little at a time until it says no: a sample for the
    /// left and one for the right, one after the other.
    pub fn tell(mut self, mut told: impl FnMut(&[i16]) -> bool) -> io::Result<()> {
        let film = self.film;
        film.blocks(self.picture, |time, held| {
            self.hear(time, held).is_none_or(&mut told)
        })?;
        Ok(())
    }

    fn hear(&mut self, time: i64, held: &[u8]) -> Option<&[i16]> {
        let heard = self.listener.hear(held);
        let early = self.from.saturating_sub(self.sound.place(time)?);
        heard.get(early as usize * SPEAKERS..)
    }
}
