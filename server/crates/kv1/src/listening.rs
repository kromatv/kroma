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
        const FIRST: usize = PICTURE + 1;
        let mut read = Vec::new();
        let film = self.film;
        for span in film.spans(self.picture, film.seconds_of_a_part()) {
            read.clear();
            let samples = film.read(span, &mut read)?;
            let heard = samples.iter().filter(|sample| sample.of == FIRST);
            for (time, held) in heard.filter_map(|at| Some((at.time, read.get(at.range())?))) {
                if self.hear(time, held).is_some_and(|sound| !told(sound)) {
                    return Ok(());
                }
            }
        }
        Ok(())
    }

    fn hear(&mut self, time: i64, held: &[u8]) -> Option<&[i16]> {
        let heard = self.listener.hear(held);
        let early = self.from.saturating_sub(self.sound.place(time)?);
        heard.get(early as usize * SPEAKERS..)
    }
}
