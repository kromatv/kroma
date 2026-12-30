use std::io;

use kv1_sound::Loudness;

use crate::film::Film;
use crate::track::PICTURE;

impl Film {
    /// Goes through the film to tell how loud the first sound it was opened for is.
    /// `None` once `goes_on` says no, and where that sound is one players are only
    /// ever given as it is.
    pub fn loudness(&self, mut goes_on: impl FnMut() -> bool) -> io::Result<Option<Loudness>> {
        const FIRST: usize = PICTURE + 1;
        let Some(mut meter) = self.sounds().first().and_then(|sound| sound.meter()) else {
            return Ok(None);
        };
        let mut read = Vec::new();
        for span in self.spans(0, self.seconds_of_a_part()) {
            if !goes_on() {
                return Ok(None);
            }
            read.clear();
            let samples = self.read(span, &mut read)?;
            let heard = samples.iter().filter(|sample| sample.of == FIRST);
            meter.hear(heard.filter_map(|sample| read.get(sample.range())));
        }
        Ok(Some(meter.loudness()))
    }
}
